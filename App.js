/**
 * App.js – root of the OhBaBu Provider app.
 *
 * Navigation structure (stack-based, manual):
 *
 *   LoginScreen  ──▶  BookedSlotsScreen  ──▶  BookingDetailsScreen
 *                                                   │
 *                                          PublishAvailabilityScreen
 *
 * Navigation is handled by passing a lightweight `navigation` prop that
 * exposes `navigate(name)` and `replace(name)`.  This keeps the project
 * dependency-free until React Navigation is installed.
 *
 * Firebase credentials will be added later via google-services.json /
 * GoogleService-Info.plist.
 */

import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import LoginScreen from './src/screens/LoginScreen';
import BookedSlotsScreen from './src/screens/BookedSlotsScreen';
import MyAvailabilityScreen from './src/screens/MyAvailabilityScreen';
import PublishAvailabilityScreen from './src/screens/PublishAvailabilityScreen';
import BookingDetailsScreen from './src/screens/BookingDetailsScreen';
import FeedbackScreen from './src/screens/FeedbackScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import auth from '@react-native-firebase/auth';

// ─── Screen registry ──────────────────────────────────────────────────────────
const SCREENS = {
  Login: 'Login',
  Home: 'Home',
  MyAvailability: 'MyAvailability',
  PublishAvailability: 'PublishAvailability',
  BookingDetails: 'BookingDetails',
  Feedback: 'Feedback',
};

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState(SCREENS.Login);
  const [routeParams, setRouteParams] = useState({});

  // Lightweight navigation object shared with every screen.
  const navigation = {
    navigate: (name, params = {}) => {
      setRouteParams(params);
      setScreen(name);
    },
    replace: (name, params = {}) => {
      setRouteParams(params);
      setScreen(name);
    },
    goBack: () => setScreen(SCREENS.Login),
    route: { params: routeParams },
  };

  // Sign-out: clears all stored session data, returns to Login.
  async function handleSignOut() {
    try {
      await auth().signOut();
    } catch (_) {
      // Ignore – may not be signed in via Firebase in all cases.
    }
    try {
      await AsyncStorage.multiRemove([
        'token',
        'reftoken',
        'username',
        'agencyId',
        'agencyname',
        'firstName',
        'lastName',
        'languageID',
        'themeID',
        'agencychannel',
      ]);
    } catch (_) {
      // Non-fatal
    }
    setScreen(SCREENS.Login);
  }

  switch (screen) {
    case SCREENS.MyAvailability:
      return (
        <SafeAreaProvider>
          <MyAvailabilityScreen
            navigation={navigation}
            onBack={() => setScreen(SCREENS.Home)}
          />
        </SafeAreaProvider>
      );

    case SCREENS.PublishAvailability:
      return (
        <SafeAreaProvider>
          <PublishAvailabilityScreen
            navigation={navigation}
            order={routeParams.order}
            slot={routeParams.slot}
            onBack={() => setScreen(SCREENS.Home)}
            onClose={() => setScreen(SCREENS.Home)}
            onPublished={() => setScreen(SCREENS.Home)}
          />
        </SafeAreaProvider>
      );

    case SCREENS.BookingDetails:
      return (
        <SafeAreaProvider>
          <BookingDetailsScreen
            navigation={navigation}
            order={routeParams.order || {
              id: routeParams.orderId || routeParams.slotId,
              providerId: routeParams.providerId,
            }}
            onBack={() => setScreen(SCREENS.Home)}
            onOrderUpdated={() => setScreen(SCREENS.Home)}
          />
        </SafeAreaProvider>
      );

    case SCREENS.Feedback:
      return (
        <SafeAreaProvider>
          <FeedbackScreen
            visible
            orderId={routeParams.orderId}
            providerId={routeParams.providerId}
            onClose={() => setScreen(SCREENS.Home)}
            onSubmitted={() => setScreen(SCREENS.Home)}
          />
        </SafeAreaProvider>
      );

    case SCREENS.Home:
      return (
        <SafeAreaProvider>
          <BookedSlotsScreen
            navigation={navigation}
            onSignOut={handleSignOut}
          />
        </SafeAreaProvider>
      );

    case SCREENS.Login:
    default:
      return (
        <SafeAreaProvider>
          <LoginScreen navigation={navigation} />
        </SafeAreaProvider>
      );
  }
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F7FC',
  },
});
