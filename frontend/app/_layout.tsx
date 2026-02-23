import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="consultation/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="consultation/[id]" />
        <Stack.Screen name="patient/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="patient/[id]" />
      </Stack>
    </>
  );
}
