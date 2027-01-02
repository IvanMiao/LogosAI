import type { AuthAttempt } from './useAuthAttempt';
import { Input } from '@/components/ui/input';
import {
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { authClient, useAuth } from '@/features/auth';
import {
  getAuthErrorMessage,
  validateAuthFields,
  type AuthFieldErrors,
  type AuthFields,
  type AuthMode,
} from './auth-helpers';

interface EmailAuthFormProps {
  mode: AuthMode;
  nextPath: string;
  attempt: AuthAttempt;
}

const EMPTY_FIELDS: AuthFields = { name: '', email: '', password: '' };

function submitCredentials(mode: AuthMode, fields: AuthFields, callbackURL: string, signal: AbortSignal) {
  const credentials = { email: fields.email.trim(), password: fields.password, callbackURL };
  if (mode === 'sign-up') {
    return authClient.signUp.email({ ...credentials, name: fields.name.trim() }, { signal });
  }
  return authClient.signIn.email(credentials, { signal });
}

export function EmailAuthForm({
  mode,
  nextPath,
  attempt,
}: EmailAuthFormProps): ReactElement {
  const navigate = useNavigate();
  const auth = useAuth();
  const [fields, setFields] = useState<AuthFields>(EMPTY_FIELDS);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const isSubmitting = attempt.pending === 'email';
  const nameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const setField = (field: keyof AuthFields, value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    attempt.clearError();
  };

  const validateField = (field: keyof AuthFields) => {
    const nextErrors = validateAuthFields(fields, mode);
    setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
  };

  const focusFirstError = (nextErrors: AuthFieldErrors) => {
    if (nextErrors.name) nameRef.current?.focus();
    else if (nextErrors.email) emailRef.current?.focus();
    else if (nextErrors.password) passwordRef.current?.focus();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (attempt.pending) return;
    const nextErrors = validateAuthFields(fields, mode);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors);
      return;
    }

    await attempt.run('email', async (signal) => {
      const result = await submitCredentials(mode, fields, nextPath, signal);
      if (signal.aborted) return;
      if (result.error) return getAuthErrorMessage(result.error);
      await auth.refreshSession();
      if (!signal.aborted) navigate(nextPath, { replace: true });
    });
  };

  return (
    <form noValidate className="space-y-4" onSubmit={(event) => { handleSubmit(event).catch(() => undefined); }}>
      {mode === 'sign-up' ? (
        <AuthInput
          inputRef={nameRef}
          id="auth-name"
          label="Name"
          value={fields.name}
          autoComplete="name"
          error={errors.name}
          onBlur={() => validateField('name')}
          onChange={(value) => setField('name', value)}
        />
      ) : null}
      <AuthInput
        inputRef={emailRef}
        id="auth-email"
        label="Email"
        type="email"
        value={fields.email}
        autoComplete="email"
        error={errors.email}
        onBlur={() => validateField('email')}
        onChange={(value) => setField('email', value)}
      />
      <PasswordInput
        inputRef={passwordRef}
        mode={mode}
        value={fields.password}
        error={errors.password}
        onBlur={() => validateField('password')}
        onChange={(value) => setField('password', value)}
      />
      <p role="alert" className="min-h-5 text-sm font-bold text-error-foreground">
        {attempt.error}
      </p>
      <Button type="submit" className="h-12 w-full" disabled={attempt.pending !== null}>
        {isSubmitting ? <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
        {mode === 'sign-up' ? 'Create account' : 'Sign in'}
      </Button>
    </form>
  );
}

interface AuthInputProps {
  inputRef: RefObject<HTMLInputElement | null>;
  id: string;
  label: string;
  value: string;
  autoComplete: string;
  type?: 'text' | 'email';
  error?: string;
  onBlur: () => void;
  onChange: (value: string) => void;
}

function AuthInput({
  inputRef,
  id,
  label,
  value,
  autoComplete,
  type = 'text',
  error,
  onBlur,
  onChange,
}: AuthInputProps): ReactElement {
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-black">{label}</label>
      <Input
        ref={inputRef}
        id={id}
        name={id.replace('auth-', '')}
        type={type}
        value={value}
        required
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        className="shadow-hard-sm"
      />
      {error ? <p id={errorId} className="mt-1 text-sm font-bold text-error-foreground">{error}</p> : null}
    </div>
  );
}

interface PasswordInputProps extends Pick<AuthInputProps, 'inputRef' | 'value' | 'error' | 'onBlur' | 'onChange'> {
  mode: AuthMode;
}

function PasswordInput({ inputRef, mode, value, error, onBlur, onChange }: PasswordInputProps): ReactElement {
  const [showPassword, setShowPassword] = useState(false);
  return (
    <div>
      <label htmlFor="auth-password" className="mb-2 block text-sm font-black">Password</label>
      <div className="relative">
        <Input
          ref={inputRef}
          id="auth-password"
          name="password"
          type={showPassword ? 'text' : 'password'}
          value={value}
          required
          autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'auth-password-error' : 'auth-password-help'}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          className="pe-12 shadow-hard-sm"
        />
        <IconButton
          className="absolute end-0 top-0"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          onClick={() => setShowPassword((visible) => !visible)}
        >
          {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </IconButton>
      </div>
      <p id="auth-password-help" className="mt-1 text-xs text-muted-foreground">
        {mode === 'sign-up' ? 'Use at least 10 characters.' : 'Use the password for this account.'}
      </p>
      {error ? (
        <p id="auth-password-error" className="mt-1 text-sm font-bold text-error-foreground">
          {error}
        </p>
      ) : null}
    </div>
  );
}
