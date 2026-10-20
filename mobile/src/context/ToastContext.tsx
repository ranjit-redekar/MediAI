// Native stand-in for src/context/ToastContext.tsx (swapped in by metro.config.js).
// Shared code only toasts on failures ("Not saved"), so a native alert is enough.
// ponytail: Alert, not a toast stack — build one when success toasts are needed.
import React from 'react';
import { Alert } from 'react-native';

interface ToastOptions { description?: string }

const toast = (title: string, options: ToastOptions = {}) => Alert.alert(title, options.description);
const value = { toast, dismiss: () => {} };

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => <>{children}</>;
export const useToast = () => value;
