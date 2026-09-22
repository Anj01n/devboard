import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { FormField } from '../../components/FormField';
import { toFormErrors } from '../../lib/form-errors';
import { AuthLayout } from './AuthLayout';
import styles from './AuthPage.module.css';

export function RegisterPage() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const mutation = useMutation({ mutationFn: register });
  const errors = mutation.isError ? toFormErrors(mutation.error) : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ name, email, password });
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Boards, columns and cards — shared in real time."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form className={styles.form} onSubmit={handleSubmit}>
        <FormField
          label="Name"
          autoComplete="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors?.fields['name']}
        />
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
          // "new-password" lets password managers offer to generate one,
          // instead of autofilling an existing password into a signup form.
          autoComplete="new-password"
          required
          // Mirrors the server rule. The cap exists because bcrypt ignores
          // everything after 72 bytes.
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="8 to 72 characters."
          error={errors?.fields['password']}
        />

        {errors?.form && (
          <p className={styles.formError} role="alert">
            {errors.form}
          </p>
        )}

        <button className={styles.submit} type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  );
}
