/**
 * PublishAvailabilityScreen.js
 *
 * Allows the provider to publish new availability slots.
 *
 * API: POST /provider-slots/provider/{providerId}
 *
 * When triggered from BookingDetailsScreen (Suggest flow), the order prop is
 * present and the screen lets the provider propose a new time.
 * The screen builds one or more ProviderSlot objects from the selected hours
 * and minutes and posts them all to the backend.
 *
 * ProviderSlot request body:
 *   providerId      – Long (from AsyncStorage 'agencyId' or 'username')
 *   slotDate        – "YYYY-MM-DD"
 *   startTime       – "YYYY-MM-DDTHH:mm:ss"
 *   endTime         – "YYYY-MM-DDTHH:mm:ss"
 *   slotDurationMins– number  (default 15)
 *   status          – "AVAILABLE"
 *   remarks         – string | null
 */

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  createProviderSlot,
  deleteProviderSlot,
  updateProviderSlot,
} from '../../src/utils/api';

// ─── Colour tokens ─────────────────────────────────────────────────────────────
const COLORS = {
  background: '#F4F7FC',
  navy: '#19365A',
  green: '#279653',
  paleGreen: '#E1F1D9',
  white: '#FFFFFF',
  border: '#DCE4F0',
  text: '#687B98',
  blue: '#2D63ED',
};

// ─── Hour / minute options ─────────────────────────────────────────────────────
// Each hour entry has a unique id (used as the state key) and a 24-hour value
// for building ISO datetime strings.
const HOURS = [
  { id: 'h06', label: '6',  value24: 6  },
  { id: 'h07', label: '7',  value24: 7  },
  { id: 'h08', label: '8',  value24: 8  },
  { id: 'h09', label: '9',  value24: 9  },
  { id: 'h10', label: '10', value24: 10 },
  { id: 'h11', label: '11', value24: 11 },
  { id: 'h12', label: '12', value24: 12 },
  { id: 'h13', label: '1',  value24: 13 },
  { id: 'h14', label: '2',  value24: 14 },
  { id: 'h15', label: '3',  value24: 15 },
  { id: 'h16', label: '4',  value24: 16 },
  { id: 'h17', label: '5',  value24: 17 },
  { id: 'h18', label: '6',  value24: 18 },
  { id: 'h19', label: '7',  value24: 19 },
  { id: 'h20', label: '8',  value24: 20 },
  { id: 'h21', label: '9',  value24: 21 },
];

const MINUTES = ['00', '15', '30', '45'];
const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const REPEAT_OPTIONS = [
  { value: 'once', label: 'Only this date' },
  { value: '3-days', label: '3 days', days: 3 },
  { value: '5-days', label: '5 days', days: 5 },
  { value: '1-week', label: '1 week', days: 7 },
  { value: '2-weeks', label: '2 weeks', days: 14 },
  { value: '1-month', label: '1 month', months: 1 },
  { value: '3-months', label: '3 months', months: 3 },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Pad a number to 2 digits */
const pad2 = (n) => String(n).padStart(2, '0');

/** Build an ISO datetime string for a given date, hour (24h), and minute */
function buildDateTime(dateStr, hour24, minuteStr) {
  // dateStr is "YYYY-MM-DD"
  return `${dateStr}T${pad2(hour24)}:${minuteStr}:00`;
}

/** Get today's date as "YYYY-MM-DD" */
function todayStr() {
  const date = new Date();
  return dateToString(date);
}

function dateToString(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function dateFromString(dateStr) {
  const [year, month, day] = String(dateStr).split('-').map(Number);
  return new Date(year, month - 1, day);
}

function isValidDateString(dateStr) {
  const date = dateFromString(dateStr);
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    && !Number.isNaN(date.getTime())
    && dateToString(date) === dateStr;
}

function addDays(dateStr, days) {
  const date = dateFromString(dateStr);
  date.setDate(date.getDate() + days);
  return dateToString(date);
}

function endOfMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0);
}

function getRepeatEndDate(startDate, repeatValue) {
  const option = REPEAT_OPTIONS.find((item) => item.value === repeatValue);
  if (!option || option.value === 'once') return startDate;
  if (option.days) return addDays(startDate, option.days - 1);

  const start = dateFromString(startDate);
  const targetMonth = start.getMonth() + option.months;
  const targetYear = start.getFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = targetMonth % 12;
  const targetLastDay = endOfMonth(targetYear, normalizedMonth).getDate();
  const targetDate = Math.min(start.getDate(), targetLastDay);
  const sameDateExists = targetDate === start.getDate();
  if (!sameDateExists) {
    return dateToString(endOfMonth(targetYear, normalizedMonth));
  }
  return addDays(
    `${targetYear}-${pad2(normalizedMonth + 1)}-${pad2(targetDate)}`,
    -1
  );
}

function getDateRange(startDate, endDate) {
  const dates = [];
  let current = startDate;
  while (current <= endDate) {
    dates.push(current);
    current = addDays(current, 1);
  }
  return dates;
}

function formatSelectedDate(dateStr) {
  return dateFromString(dateStr).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatMonth(year, monthIndex) {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

function formatEditableTime(timeStr) {
  if (!timeStr) return '';
  const match = String(timeStr).match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  return String(timeStr).slice(0, 5);
}

function toDateTime(dateStr, timeStr) {
  const normalizedTime = String(timeStr).match(/^(\d{1,2}):(\d{2})$/);
  if (!normalizedTime) return `${dateStr}T${timeStr}:00`;
  return `${dateStr}T${pad2(normalizedTime[1])}:${normalizedTime[2]}:00`;
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function PublishAvailabilityScreen({
  order,
  slot,
  navigation,
  onBack,
  onClose,
  onPublished,
}) {
  const [selectedHours, setSelectedHours] = useState([]);
  const [selectedMinutes, setSelectedMinutes] = useState([]);
  const [slotDuration, setSlotDuration] = useState('15');
  const [note, setNote] = useState('');
  const [slotDate, setSlotDate] = useState(todayStr());
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [providerId, setProviderId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [repeatValue, setRepeatValue] = useState('once');
  const initialDate = dateFromString(slotDate);
  const [calendarMonth, setCalendarMonth] = useState({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth(),
  });
  const isEditMode = Boolean(slot);
  const slotId = slot?.id || slot?.slotId || slot?.providerSlotId;

  // Load the provider/agent ID from AsyncStorage
  useEffect(() => {
    async function loadProviderId() {
      const navigationProviderId = navigation?.route?.params?.providerId;
      const orderProviderId = order?.providerId || order?.agentid || order?.agentId;
      if (navigationProviderId || orderProviderId) {
        setProviderId(String(navigationProviderId || orderProviderId));
        return;
      }

      // Prefer the agency numeric ID; fall back to username (phone)
      const agencyId = await AsyncStorage.getItem('agencyId');
      const username = await AsyncStorage.getItem('username');
      setProviderId(agencyId || username);
    }
    loadProviderId();
  }, [navigation, order]);

  // If order has a date, default to that date
  useEffect(() => {
    if (order?.orderDate) setSlotDate(String(order.orderDate).slice(0, 10));
    else if (order?.deliveryDate) setSlotDate(String(order.deliveryDate).slice(0, 10));
  }, [order]);

  useEffect(() => {
    const date = dateFromString(slotDate);
    setCalendarMonth({ year: date.getFullYear(), month: date.getMonth() });
  }, [slotDate]);

  useEffect(() => {
    if (!slot) return;
    setSlotDate(String(slot.slotDate || '').slice(0, 10));
    setEditStartTime(formatEditableTime(slot.startTime));
    setEditEndTime(formatEditableTime(slot.endTime));
    setNote(slot.remarks || slot.note || '');
  }, [slot]);

  function toggleHour(hourId) {
    setSelectedHours((curr) =>
      curr.includes(hourId) ? curr.filter((id) => id !== hourId) : [...curr, hourId]
    );
  }

  function toggleMinute(minute) {
    setSelectedMinutes((curr) =>
      curr.includes(minute) ? curr.filter((v) => v !== minute) : [...curr, minute]
    );
  }

  function changeCalendarMonth(offset) {
    const next = new Date(calendarMonth.year, calendarMonth.month + offset, 1);
    setCalendarMonth({ year: next.getFullYear(), month: next.getMonth() });
  }

  function selectCalendarDate(dateStr) {
    const date = dateFromString(dateStr);
    if (dateStr < todayStr() || date.getDay() === 0) return;
    setSlotDate(dateStr);
    setCalendarOpen(false);
  }

  function getCalendarDays() {
    const firstDay = new Date(calendarMonth.year, calendarMonth.month, 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(
      calendarMonth.year,
      calendarMonth.month + 1,
      0
    ).getDate();
    return [
      ...Array(mondayOffset).fill(null),
      ...Array.from({ length: daysInMonth }, (_, index) => (
        `${calendarMonth.year}-${pad2(calendarMonth.month + 1)}-${pad2(index + 1)}`
      )),
    ];
  }

  const repeatOption = REPEAT_OPTIONS.find((option) => option.value === repeatValue);
  const repeatEndDate = getRepeatEndDate(slotDate, repeatValue);
  const allRepeatDates = getDateRange(slotDate, repeatEndDate);
  const eligibleDates = allRepeatDates.filter(
    (date) => dateFromString(date).getDay() !== 0
  );
  const skippedSundays = allRepeatDates.length - eligibleDates.length;
  const timeCombinationCount = selectedHours.length * selectedMinutes.length;
  const totalSlots = eligibleDates.length * timeCombinationCount;

  function confirmDelete() {
    if (!slotId || !providerId) {
      Alert.alert('Error', 'Availability slot details are unavailable.');
      return;
    }

    Alert.alert(
      'Delete availability',
      'Are you sure you want to delete this availability slot?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              await deleteProviderSlot(providerId, slotId);
              Alert.alert('Deleted', 'Availability slot deleted successfully.', [
                { text: 'OK', onPress: onPublished || onClose },
              ]);
            } catch (err) {
              Alert.alert('Error', err.message || 'Failed to delete availability.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  }

  // ── Publish ────────────────────────────────────────────────────────────────
  async function publishAvailability() {
    if (isEditMode) {
      if (!slotId || !slotDate || !editStartTime || !editEndTime) {
        Alert.alert('Missing details', 'Enter the slot date, start time, and end time.');
        return;
      }
      if (!providerId) {
        Alert.alert('Not ready', 'Provider ID not found. Please try again.');
        return;
      }

      setLoading(true);
      try {
        await updateProviderSlot(providerId, slotId, {
          slotDate,
          startTime: toDateTime(slotDate, editStartTime),
          endTime: toDateTime(slotDate, editEndTime),
          slotDurationMins: slot.slotDurationMins || 15,
          status: slot.status || 'AVAILABLE',
          remarks: note.trim() || null,
        });
        Alert.alert('Updated', 'Availability slot updated successfully.', [
          { text: 'OK', onPress: onPublished || onClose },
        ]);
      } catch (err) {
        Alert.alert('Error', err.message || 'Failed to update availability.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (selectedHours.length === 0 || selectedMinutes.length === 0) {
      Alert.alert('Select availability', 'Choose at least one hour and one minute option.');
      return;
    }

    if (
      !isValidDateString(slotDate)
      || slotDate < todayStr()
      || dateFromString(slotDate).getDay() === 0
    ) {
      Alert.alert('Select a valid date', 'Choose today or a future date that is not Sunday.');
      return;
    }

    if (!providerId) {
      Alert.alert('Not ready', 'Provider ID not found. Please try again.');
      return;
    }

    if (!/^\d+$/.test(slotDuration) || Number(slotDuration) <= 0) {
      Alert.alert('Invalid duration', 'Slot duration must be a positive whole number.');
      return;
    }

    if (!repeatOption) {
      Alert.alert('Invalid repeat option', 'Choose a valid repeat period.');
      return;
    }

    if (eligibleDates.length === 0) {
      Alert.alert('No eligible dates', 'The selected repeat period has no eligible dates.');
      return;
    }

    const durationMins = Number(slotDuration);

    const slots = [];
    for (const date of eligibleDates) {
      for (const hourId of selectedHours) {
        const hourEntry = HOURS.find((h) => h.id === hourId);
        if (!hourEntry) continue;
        for (const minute of selectedMinutes) {
          const minuteValue = Number(minute);
          const totalMinutes = hourEntry.value24 * 60 + minuteValue + durationMins;
          const endHour = Math.floor(totalMinutes / 60) % 24;
          const endMin = totalMinutes % 60;

          slots.push({
            slotDate: date,
            startTime: buildDateTime(date, hourEntry.value24, minute),
            endTime: buildDateTime(date, endHour, pad2(endMin)),
            slotDurationMins: durationMins,
            status: 'AVAILABLE',
            remarks: note.trim() || null,
          });
        }
      }
    }

    setLoading(true);
    let succeeded = 0;
    try {
      for (const slotPayload of slots) {
        await createProviderSlot(providerId, slotPayload);
        succeeded += 1;
      }

      Alert.alert(
        'Published',
        `${succeeded} availability slot${succeeded !== 1 ? 's' : ''} published successfully.`,
        [{ text: 'OK', onPress: onPublished || onClose }]
      );
    } catch (err) {
      const failed = 1;
      const notAttempted = slots.length - succeeded - failed;
      Alert.alert(
        'Publishing stopped',
        `${succeeded} succeeded, ${failed} failed, and ${notAttempted} not attempted.\n\n${err.message || 'Failed to publish availability.'}`
      );
    } finally {
      setLoading(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  // Derive display month/day from slotDate
  const [, month, day] = slotDate.split('-');
  const monthNames = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const monthLabel = monthNames[parseInt(month, 10) - 1] || month;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Back button */}
        <Pressable
          accessibilityRole="button"
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>{isEditMode ? 'My Availability' : 'Back'}</Text>
        </Pressable>

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>OHBABU · PROVIDER</Text>
            <Text style={styles.title}>
              {isEditMode ? 'Edit Availability' : 'Publish Availability'}
            </Text>
            <Text style={styles.subtitle}>
              {isEditMode ? 'Update your calendar slot details.' : 'Choose the hours when you are available.'}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose availability date"
            onPress={() => setCalendarOpen((open) => !open)}
            style={({ pressed }) => [styles.dateBadge, pressed && styles.pressed]}
          >
            <Text style={styles.dateMonth}>{monthLabel}</Text>
            <Text style={styles.dateDay}>{day}</Text>
          </Pressable>
        </View>

        {order ? (
          <Text style={styles.bookingReference}>Booking #{order.id}</Text>
        ) : null}

        <View style={styles.selectedDateSection}>
          <Text style={styles.fieldLabel}>Selected date</Text>
          <Text style={styles.selectedDateText}>{formatSelectedDate(slotDate)}</Text>
        </View>

        {calendarOpen ? (
          <View style={styles.calendarCard}>
            <View style={styles.calendarHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => changeCalendarMonth(-1)}
                style={styles.calendarNavButton}
              >
                <Text style={styles.calendarNavText}>‹</Text>
              </Pressable>
              <Text style={styles.calendarMonth}>{formatMonth(calendarMonth.year, calendarMonth.month)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={() => changeCalendarMonth(1)}
                style={styles.calendarNavButton}
              >
                <Text style={styles.calendarNavText}>›</Text>
              </Pressable>
            </View>
            <View style={styles.weekdayRow}>
              {WEEKDAYS.map((weekday) => (
                <Text key={weekday} style={styles.weekdayText}>{weekday}</Text>
              ))}
            </View>
            <View style={styles.calendarGrid}>
              {getCalendarDays().map((dateStr, index) => {
                if (!dateStr) {
                  return <View key={`empty-${index}`} style={styles.calendarDay} />;
                }
                const date = dateFromString(dateStr);
                const disabled = dateStr < todayStr() || date.getDay() === 0;
                const selected = dateStr === slotDate;
                return (
                  <Pressable
                    key={dateStr}
                    accessibilityRole="button"
                    accessibilityState={{ disabled, selected }}
                    disabled={disabled}
                    onPress={() => selectCalendarDate(dateStr)}
                    style={[
                      styles.calendarDay,
                      selected && styles.selectedCalendarDay,
                      disabled && styles.disabledCalendarDay,
                    ]}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        selected && styles.selectedCalendarDayText,
                        disabled && styles.disabledCalendarDayText,
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {!isEditMode ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Repeat availability</Text>
            <View style={styles.repeatOptions}>
              {REPEAT_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: repeatValue === option.value }}
                  onPress={() => setRepeatValue(option.value)}
                  style={[
                    styles.repeatOption,
                    repeatValue === option.value && styles.selectedRepeatOption,
                  ]}
                >
                  <Text
                    style={[
                      styles.repeatOptionText,
                      repeatValue === option.value && styles.selectedRepeatOptionText,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {isEditMode ? (
          <View style={styles.section}>
            <Text style={styles.fieldLabel}>Slot Date</Text>
            <TextInput
              accessibilityLabel="Slot date"
              style={styles.discountInput}
              value={slotDate}
              onChangeText={setSlotDate}
              placeholder="YYYY-MM-DD"
            />
            <Text style={styles.fieldLabel}>Start Time</Text>
            <TextInput
              accessibilityLabel="Start time"
              style={styles.discountInput}
              value={editStartTime}
              onChangeText={setEditStartTime}
              placeholder="HH:mm"
            />
            <Text style={styles.fieldLabel}>End Time</Text>
            <TextInput
              accessibilityLabel="End time"
              style={styles.discountInput}
              value={editEndTime}
              onChangeText={setEditEndTime}
              placeholder="HH:mm"
            />
          </View>
        ) : null}

        {/* Hours grid */}
        {!isEditMode && <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hours</Text>
          <View style={styles.hoursGrid}>
            {HOURS.map((hour) => {
              const selected = selectedHours.includes(hour.id);
              return (
                <Pressable
                  key={hour.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => toggleHour(hour.id)}
                  style={[styles.hourButton, selected && styles.selectedOption]}
                >
                  <Text style={[styles.optionText, selected && styles.selectedOptionText]}>
                    {hour.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>}

        {/* Minutes row */}
        {!isEditMode && <View style={styles.section}>
          <Text style={styles.sectionTitle}>Minutes</Text>
          <View style={styles.minuteRow}>
            {MINUTES.map((minute) => {
              const selected = selectedMinutes.includes(minute);
              return (
                <Pressable
                  key={minute}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => toggleMinute(minute)}
                  style={[styles.minuteButton, selected && styles.selectedOption]}
                >
                  <Text style={[styles.optionText, selected && styles.selectedOptionText]}>
                    {minute}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>}

        {/* Slot duration */}
        {!isEditMode && <View style={styles.section}>
          <Text style={styles.fieldLabel}>Slot Duration (minutes)</Text>
          <TextInput
            accessibilityLabel="Slot duration in minutes"
            style={styles.discountInput}
            value={slotDuration}
            onChangeText={(v) => setSlotDuration(v.replace(/\D/g, '').slice(0, 3))}
            keyboardType="number-pad"
            placeholder="15"
            maxLength={3}
          />
        </View>}

        {/* Note */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>Note</Text>
          <TextInput
            accessibilityLabel="Availability note"
            style={styles.noteInput}
            value={note}
            onChangeText={setNote}
            placeholder="Add any instructions..."
            placeholderTextColor="#8793A5"
            multiline
            textAlignVertical="top"
            maxLength={300}
          />
        </View>

        {!isEditMode ? (
          <View style={styles.previewCard}>
            <Text style={styles.sectionTitle}>Availability preview</Text>
            <Text style={styles.previewText}>Starts: {formatSelectedDate(slotDate)}</Text>
            <Text style={styles.previewText}>Repeat: {repeatOption?.label || 'Invalid'}</Text>
            <Text style={styles.previewText}>Ends: {formatSelectedDate(repeatEndDate)}</Text>
            <Text style={styles.previewText}>Sundays skipped: {skippedSundays}</Text>
            <Text style={styles.previewText}>Eligible dates: {eligibleDates.length}</Text>
            <Text style={styles.previewText}>
              Time combinations per date: {timeCombinationCount}
            </Text>
            <Text style={styles.previewTotal}>Total slots: {totalSlots}</Text>
          </View>
        ) : null}

        {/* Action buttons */}
        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            onPress={publishAvailability}
            disabled={loading}
            style={({ pressed }) => [
              styles.publishButton,
              pressed && styles.pressed,
              loading && { opacity: 0.6 },
            ]}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.actionText}>{isEditMode ? 'Update' : 'Publish'}</Text>
            )}
          </Pressable>

          {isEditMode ? (
            <Pressable
              accessibilityRole="button"
              onPress={confirmDelete}
              disabled={loading}
              style={({ pressed }) => [styles.deleteActionButton, pressed && styles.pressed]}
            >
              <Text style={styles.actionText}>Delete</Text>
            </Pressable>
          ) : null}

          {!isEditMode && <Pressable
            accessibilityRole="button"
            onPress={onClose}
            disabled={loading}
            style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>Close</Text>
          </Pressable>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingBottom: 32 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginBottom: 22,
  },
  backArrow: { color: COLORS.blue, fontSize: 30, marginRight: 8 },
  backText: { color: COLORS.blue, fontSize: 13, fontWeight: '700' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerText: { flex: 1, paddingRight: 12 },
  eyebrow: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  title: { color: COLORS.navy, fontSize: 24, fontWeight: '800' },
  subtitle: { color: COLORS.text, fontSize: 13, lineHeight: 19, marginTop: 7 },
  dateBadge: {
    width: 60,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
  },
  dateMonth: { color: COLORS.green, fontSize: 11, fontWeight: '800' },
  dateDay: { color: COLORS.navy, fontSize: 23, fontWeight: '800' },
  bookingReference: { color: COLORS.text, fontSize: 12, marginBottom: 20 },
  selectedDateSection: { marginBottom: 14 },
  selectedDateText: { color: COLORS.navy, fontSize: 16, fontWeight: '700' },
  calendarCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 22,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  calendarNavButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: COLORS.background,
  },
  calendarNavText: { color: COLORS.blue, fontSize: 26, lineHeight: 28 },
  calendarMonth: { color: COLORS.navy, fontSize: 15, fontWeight: '800' },
  weekdayRow: { flexDirection: 'row', marginBottom: 8 },
  weekdayText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarDay: {
    width: '14.285%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  calendarDayText: { color: COLORS.navy, fontSize: 13, fontWeight: '600' },
  selectedCalendarDay: { backgroundColor: COLORS.blue },
  selectedCalendarDayText: { color: COLORS.white, fontWeight: '800' },
  disabledCalendarDay: { opacity: 0.35 },
  disabledCalendarDayText: { color: COLORS.text },
  section: { marginBottom: 24 },
  sectionTitle: { color: COLORS.navy, fontSize: 16, fontWeight: '800', marginBottom: 14 },
  repeatOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  repeatOption: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: COLORS.white,
  },
  selectedRepeatOption: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  repeatOptionText: { color: COLORS.navy, fontSize: 12, fontWeight: '700' },
  selectedRepeatOptionText: { color: COLORS.white },
  hoursGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  hourButton: {
    width: '23%',
    minHeight: 45,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.paleGreen,
    borderWidth: 1,
    borderColor: '#BEDCB3',
    borderRadius: 10,
  },
  minuteRow: { flexDirection: 'row', gap: 8 },
  minuteButton: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.paleGreen,
    borderWidth: 1,
    borderColor: '#BEDCB3',
    borderRadius: 10,
  },
  selectedOption: { backgroundColor: COLORS.green, borderColor: COLORS.green },
  optionText: { color: COLORS.navy, fontSize: 13, fontWeight: '700' },
  selectedOptionText: { color: COLORS.white },
  fieldLabel: { color: COLORS.navy, fontSize: 13, fontWeight: '800', marginBottom: 9 },
  discountInput: {
    height: 45,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: COLORS.navy,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 82,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    color: COLORS.navy,
    fontSize: 13,
  },
  previewCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 22,
  },
  previewText: { color: COLORS.text, fontSize: 13, lineHeight: 21 },
  previewTotal: { color: COLORS.navy, fontSize: 15, fontWeight: '800', marginTop: 6 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  publishButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.green,
    borderRadius: 10,
  },
  closeButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.blue,
    borderRadius: 10,
  },
  actionText: { color: COLORS.white, fontSize: 14, fontWeight: '800' },
  deleteActionButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.red,
    borderRadius: 10,
  },
  pressed: { opacity: 0.78 },
});
