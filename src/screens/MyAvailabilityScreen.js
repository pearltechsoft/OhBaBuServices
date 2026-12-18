/**
 * MyAvailabilityScreen.js
 *
 * Lists and manages the provider's published availability slots.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { deleteProviderSlot, fetchSlotsByProvider } from '../../src/utils/api';

const COLORS = {
  background: '#F4F7FC',
  navy: '#19365A',
  green: '#279653',
  paleBlue: '#E8F0FF',
  white: '#FFFFFF',
  border: '#DCE4F0',
  text: '#687B98',
  blue: '#2D63ED',
  red: '#D64545',
};

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatTime(timeStr) {
  if (!timeStr) return '—';
  const date = new Date(timeStr);
  if (Number.isNaN(date.getTime())) return timeStr;
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function MyAvailabilityScreen({ navigation, onBack }) {
  const [providerId, setProviderId] = useState('');
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingSlotId, setDeletingSlotId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadProviderId() {
      const navigationProviderId = navigation?.route?.params?.providerId;
      if (navigationProviderId) {
        setProviderId(String(navigationProviderId));
        return;
      }

      const agencyId = await AsyncStorage.getItem('agencyId');
      const username = await AsyncStorage.getItem('username');
      setProviderId(agencyId || username || '');
    }

    loadProviderId().catch((err) => {
      setError(err.message || 'Unable to load provider session.');
      setLoading(false);
    });
  }, [navigation]);

  const loadSlots = useCallback(async () => {
    if (!providerId) {
      setLoading(false);
      return;
    }

    setError('');
    try {
      const data = await fetchSlotsByProvider(providerId);
      setSlots(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[MyAvailability] fetchSlotsByProvider error:', err);
      setError(err.message || 'Failed to load availability.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [providerId]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  function handleDelete(slot) {
    const slotId = slot.id || slot.slotId || slot.providerSlotId;
    if (!slotId) {
      Alert.alert('Error', 'Could not find the availability slot ID.');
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
            setDeletingSlotId(slotId);
            try {
              await deleteProviderSlot(providerId, slotId);
              await loadSlots();
            } catch (err) {
              Alert.alert('Error', err.message || 'Failed to delete availability.');
            } finally {
              setDeletingSlotId(null);
            }
          },
        },
      ]
    );
  }

  function handleRefresh() {
    setRefreshing(true);
    loadSlots();
  }

  const handleBack = onBack || navigation?.goBack;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <Pressable
          accessibilityRole="button"
          onPress={handleBack}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>Back</Text>
        </Pressable>

        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>OHBABU · PROVIDER</Text>
            <Text style={styles.title}>My Availability</Text>
            <Text style={styles.subtitle}>
              Manage the time slots customers can book.
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('PublishAvailability', { providerId })}
          style={({ pressed }) => [styles.publishButton, pressed && styles.pressed]}
        >
          <Text style={styles.publishButtonText}>+ Publish Availability</Text>
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Published slots</Text>
          <Text style={styles.sectionCount}>{slots.length} items</Text>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={COLORS.green} />
            <Text style={styles.loadingText}>Loading availability…</Text>
          </View>
        ) : error ? (
          <View style={styles.emptyCard}>
            <Text style={styles.errorTitle}>Could not load availability</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable onPress={loadSlots} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : slots.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No availability published</Text>
            <Text style={styles.emptyText}>
              Publish a slot so customers know when you are available.
            </Text>
          </View>
        ) : (
          slots.map((slot, index) => {
            const slotId = slot.id || slot.slotId || slot.providerSlotId || index;
            const isDeleting = deletingSlotId === slotId;
            return (
              <Pressable
                key={String(slotId)}
                accessibilityRole="button"
                accessibilityLabel={`Edit availability slot ${slotId}`}
                onPress={() => navigation.navigate('PublishAvailability', {
                  providerId,
                  slot,
                })}
                style={({ pressed }) => [
                  styles.slotCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.slotDetails}>
                  <Text style={styles.slotDate}>{formatDate(slot.slotDate)}</Text>
                  <Text style={styles.slotTime}>
                    {formatTime(slot.startTime)} - {formatTime(slot.endTime)}
                  </Text>
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusText}>{slot.status || 'AVAILABLE'}</Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete slot ${slotId}`}
                  onPress={(event) => {
                    event.stopPropagation();
                    handleDelete(slot);
                  }}
                  disabled={deletingSlotId !== null}
                  style={({ pressed }) => [
                    styles.deleteButton,
                    pressed && styles.pressed,
                    isDeleting && styles.disabledButton,
                  ]}
                >
                  {isDeleting ? (
                    <ActivityIndicator size="small" color={COLORS.red} />
                  ) : (
                    <Text style={styles.deleteText}>Delete</Text>
                  )}
                </Pressable>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { flexGrow: 1, padding: 20, paddingBottom: 32 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginBottom: 22,
  },
  backArrow: { color: COLORS.blue, fontSize: 30, lineHeight: 30, marginRight: 8 },
  backText: { color: COLORS.blue, fontSize: 13, fontWeight: '700' },
  header: { marginBottom: 20 },
  headerText: { paddingRight: 12 },
  eyebrow: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  title: { color: COLORS.navy, fontSize: 24, fontWeight: '800' },
  subtitle: { color: COLORS.text, fontSize: 13, lineHeight: 19, marginTop: 7 },
  publishButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.green,
    borderRadius: 12,
    marginBottom: 28,
  },
  publishButtonText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { color: COLORS.navy, fontSize: 17, fontWeight: '800' },
  sectionCount: { color: COLORS.text, fontSize: 12 },
  centered: { alignItems: 'center', paddingVertical: 48 },
  loadingText: { color: COLORS.text, fontSize: 13, marginTop: 12 },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 12,
  },
  slotDetails: { flex: 1, paddingRight: 12 },
  slotDate: { color: COLORS.navy, fontSize: 15, fontWeight: '800', marginBottom: 6 },
  slotTime: { color: COLORS.text, fontSize: 13, marginBottom: 9 },
  statusBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.paleBlue,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  statusText: { color: COLORS.blue, fontSize: 11, fontWeight: '800' },
  deleteButton: {
    minWidth: 72,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.red,
    borderRadius: 9,
    paddingHorizontal: 10,
  },
  deleteText: { color: COLORS.red, fontSize: 12, fontWeight: '800' },
  disabledButton: { opacity: 0.6 },
  emptyCard: { alignItems: 'center', paddingVertical: 48 },
  emptyTitle: { color: COLORS.navy, fontSize: 17, fontWeight: '800', marginBottom: 8 },
  errorTitle: { color: COLORS.red, fontSize: 15, fontWeight: '800', marginBottom: 8 },
  emptyText: { color: COLORS.text, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  retryButton: {
    marginTop: 16,
    backgroundColor: COLORS.blue,
    borderRadius: 9,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: COLORS.white, fontSize: 13, fontWeight: '800' },
  pressed: { opacity: 0.78 },
});
