import { useState, type FormEvent } from 'react';
import type { AuthSessionController } from '../api/auth';
import { useLocale } from '../i18n/LocaleProvider';
import './discovery-ui.css';

type AuthMode = 'login' | 'register';

export interface AuthScreenProps {
  auth: AuthSessionController;
}

export function AuthScreen({ auth }: AuthScreenProps) {
  const { locale, setLocale } = useLocale();
  const isArabic = locale === 'ar';
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const copy = isArabic
    ? {
        eyebrow: 'مساحة خيالية، بوضوح كامل',
        headline: 'تواصل على\nطريقتك.',
        intro: 'اكتشف رفقاء ذكاء اصطناعي خياليين، وتعرّف عليهم بمحادثاتك الخاصة.',
        login: 'تسجيل الدخول',
        register: 'إنشاء حساب',
        email: 'البريد الإلكتروني',
        password: 'كلمة المرور',
        submitLogin: 'متابعة إلى حسابك',
        submitRegister: 'إنشاء حسابك',
        switchLogin: 'لديك حساب؟ تسجيل الدخول',
        switchRegister: 'جديد هنا؟ إنشاء حساب',
        ai: 'كل شخصية هنا خيالية ومُنشأة بالذكاء الاصطناعي. لا يوجد أشخاص حقيقيون.',
        adult: 'للبالغين فقط · يجب أن يكون عمرك 18 عامًا أو أكثر',
        language: 'English',
        minimum: 'يجب أن تتكوّن كلمة المرور من 12 حرفًا على الأقل.',
        unexpected: 'تعذّر إكمال الطلب. حاول مرة أخرى.',
      }
    : {
        eyebrow: 'A fictional space, made clear',
        headline: 'Connection,\non your terms.',
        intro: 'Meet fictional AI companions and get to know them through thoughtful conversation.',
        login: 'Sign in',
        register: 'Create account',
        email: 'Email address',
        password: 'Password',
        submitLogin: 'Continue to your account',
        submitRegister: 'Create your account',
        switchLogin: 'Already have an account? Sign in',
        switchRegister: 'New to NEXORA? Create an account',
        ai: 'Every companion is fictional and AI-generated. There are no real people here.',
        adult: 'Adults only · You must be 18 or older',
        language: 'العربية',
        minimum: 'Password must be at least 12 characters.',
        unexpected: 'We couldn’t complete that request. Please try again.',
      };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    auth.clearError();
    setFormError('');
    if (password.length < 12) {
      setFormError(copy.minimum);
      return;
    }
    setSubmitting(true);
    try {
      await auth.authenticate(mode, { email: email.trim(), password });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : copy.unexpected);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="nx-auth" aria-labelledby="nx-auth-title">
      <section className="nx-auth__story">
        <header className="nx-brand">
          <span className="nx-brand__mark" aria-hidden="true">N</span>
          <span>NEXORA</span>
        </header>
        <div className="nx-auth__intro">
          <p className="nx-kicker">{copy.eyebrow}</p>
          <h1 id="nx-auth-title">{copy.headline}</h1>
          <p className="nx-auth__lead">{copy.intro}</p>
        </div>
        <div className="nx-auth__note">
          <span className="nx-ai-symbol" aria-hidden="true">AI</span>
          <p>{copy.ai}</p>
        </div>
        <div className="nx-auth__orb nx-auth__orb--one" aria-hidden="true" />
        <div className="nx-auth__orb nx-auth__orb--two" aria-hidden="true" />
      </section>

      <section className="nx-auth__panel" aria-label={copy.login}>
        <button
          className="nx-language"
          type="button"
          onClick={() => setLocale(isArabic ? 'en' : 'ar')}
          aria-label={copy.language}
        >
          <span aria-hidden="true">文</span>
          {copy.language}
        </button>
        <div className="nx-auth__form-wrap">
          <p className="nx-kicker">{mode === 'login' ? copy.login : copy.register}</p>
          <h2>{mode === 'login' ? copy.login : copy.register}</h2>
          <div className="nx-auth__tabs" role="tablist" aria-label={copy.login}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'is-active' : ''}
              onClick={() => { setMode('login'); setFormError(''); auth.clearError(); }}
            >
              {copy.login}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'is-active' : ''}
              onClick={() => { setMode('register'); setFormError(''); auth.clearError(); }}
            >
              {copy.register}
            </button>
          </div>
          <form className="nx-form" onSubmit={handleSubmit}>
            <label>
              <span>{copy.email}</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                dir="ltr"
              />
            </label>
            <label>
              <span>{copy.password}</span>
              <input
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={12}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                dir="ltr"
              />
            </label>
            {(formError || auth.error) && (
              <p className="nx-form__error" role="alert">{formError || auth.error}</p>
            )}
            <button className="nx-primary-button" type="submit" disabled={submitting}>
              {submitting ? <span className="nx-button-skeleton" aria-hidden="true" /> : null}
              {mode === 'login' ? copy.submitLogin : copy.submitRegister}
              <span aria-hidden="true">↗</span>
            </button>
          </form>
          <button
            className="nx-auth__switch"
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setFormError('');
              auth.clearError();
            }}
          >
            {mode === 'login' ? copy.switchRegister : copy.switchLogin}
          </button>
          <p className="nx-auth__adult">{copy.adult}</p>
        </div>
      </section>
    </main>
  );
}
