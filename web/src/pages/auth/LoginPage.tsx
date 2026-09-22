import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { FormField } from '../../components/FormField';
import { toFormErrors } from '../../lib/form-errors';
import { AuthLayout } from './AuthLayout';
import styles from './AuthPage.module.css';

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // No onSuccess navigation: signing in flips the auth state, and
  // PublicOnlyRoute redirects — back to the page that required the login.
  const mutation = useMutation({ mutationFn: login });
  const errors = mutation.isError ? toFormErrors(mutation.error) : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ email, password });
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Pick up where you left off."
      footer={
        <>
          New here? <Link to="/register">Create an account</Link>
        </>
      }
    >
      <form className={styles.form} onSubmit={handleSubmit}>
        <FormField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors?.fields['email']}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors?.fields['password']}
        />

        {errors?.form && (
          <p className={styles.formError} role="alert">
            {errors.form}
          </p>
        )}

        <button className={styles.submit} type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}
