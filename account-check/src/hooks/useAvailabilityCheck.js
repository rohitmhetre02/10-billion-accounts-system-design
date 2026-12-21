import { useCallback, useEffect, useRef, useState } from 'react';
import useDebounce from './useDebounce';
import { APP_CONFIG, AVAILABILITY_STATUS } from '../utils/constants';

/**
 * Manages debounced, race-condition-safe availability checks
 * for both username and email fields.
 */
export default function useAvailabilityCheck({
  value,
  validator,
  checker,
  messages,
  delay = APP_CONFIG.debounceMs,
}) {
  const [status, setStatus] = useState(AVAILABILITY_STATUS.IDLE);
  const [message, setMessage] = useState(messages.IDLE);
  const [checkedValue, setCheckedValue] = useState('');
  const [isChecking, setIsChecking] = useState(false);

  // Monotonically increasing ID to ignore stale out-of-order responses
  const requestIdRef = useRef(0);
  const currentValueRef = useRef(value);
  currentValueRef.current = value;
  const debouncedValue = useDebounce(value, delay);

  const runCheck = useCallback(
    async (rawInput) => {
      const normalized = rawInput.trim();
      const validation = validator(normalized);

      if (validation.empty) {
        requestIdRef.current += 1;
        setIsChecking(false);
        setStatus(AVAILABILITY_STATUS.IDLE);
        setMessage(messages.IDLE);
        setCheckedValue('');
        return;
      }

      if (!validation.valid) {
        requestIdRef.current += 1;
        setIsChecking(false);
        setStatus(AVAILABILITY_STATUS.INVALID);
        setMessage(messages.INVALID);
        setCheckedValue('');
        return;
      }

      const currentRequestId = ++requestIdRef.current;
      setIsChecking(true);
      setStatus(AVAILABILITY_STATUS.CHECKING);
      setMessage(messages.CHECKING);

      try {
        const response = await checker(normalized);

        // Ignore response if user typed something newer while awaiting
        if (
          currentRequestId !== requestIdRef.current ||
          currentValueRef.current.trim().toLowerCase() !== normalized.toLowerCase()
        ) {
          return;
        }

        setIsChecking(false);
        setCheckedValue(normalized.toLowerCase());

        if (response?.available) {
          setStatus(AVAILABILITY_STATUS.AVAILABLE);
          setMessage(messages.AVAILABLE);
        } else {
          setStatus(AVAILABILITY_STATUS.TAKEN);
          setMessage(messages.TAKEN);
        }
      } catch (error) {
        if (
          currentRequestId !== requestIdRef.current ||
          currentValueRef.current.trim().toLowerCase() !== normalized.toLowerCase()
        ) {
          return;
        }
        setIsChecking(false);
        setCheckedValue('');
        setStatus(AVAILABILITY_STATUS.ERROR);
        setMessage(error.response?.data?.error?.message || error.message || messages.ERROR);
      }
    },
    [checker, messages, validator]
  );

  // Immediately clear stale result when the live value changes
  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      requestIdRef.current += 1;
      setIsChecking(false);
      setStatus(AVAILABILITY_STATUS.IDLE);
      setMessage(messages.IDLE);
      setCheckedValue('');
      return;
    }

    const validation = validator(trimmed);
    if (!validation.valid) {
      requestIdRef.current += 1;
      setIsChecking(false);
      setStatus(AVAILABILITY_STATUS.INVALID);
      setMessage(messages.INVALID);
      setCheckedValue('');
      return;
    }

    if (trimmed.toLowerCase() !== checkedValue) {
      setStatus(AVAILABILITY_STATUS.CHECKING);
      setMessage(messages.CHECKING);
      setIsChecking(true);
    }
  }, [value, checkedValue, messages, validator]);

  // Trigger the backend lookup after debounce completes
  useEffect(() => {
    const trimmed = debouncedValue.trim();
    if (!trimmed) return;
    runCheck(trimmed);
  }, [debouncedValue, runCheck]);

  const retry = useCallback(() => {
    if (value.trim()) {
      runCheck(value);
    }
  }, [runCheck, value]);

  const isConfirmedAvailable =
    status === AVAILABILITY_STATUS.AVAILABLE &&
    value.trim().toLowerCase() === checkedValue;

  return {
    status,
    message,
    isChecking,
    isConfirmedAvailable,
    retry,
  };
}
