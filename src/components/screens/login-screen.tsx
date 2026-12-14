'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { signIn } from 'next-auth/react';
import { useFormStatus } from 'react-dom';
import { BrandMark, PrimaryButton, Screen, ScreenHeader, SoftCheck } from '@/components/shell/chrome';
import { submitVetLogin } from '@/lib/loginAction';

type LoginState = { message: string };

const initialLoginState: LoginState = { message: '' };

export function LoginScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [autoLogin, setAutoLogin] = useState(false);
  const [remember, setRemember] = useState(false);
  const [state, formAction] = useActionState(loginFromForm, initialLoginState);
  const ready = userId.trim().length > 0 && password.length > 0;

  async function loginFromForm(_current: LoginState, formData: FormData) {
    const loginId = formData.get('loginId');
    const passwordValue = formData.get('password');
    const id = typeof loginId === 'string' ? loginId : '';
    const secret = typeof passwordValue === 'string' ? passwordValue : '';
    const checked = await submitVetLogin(formData);
    if (!checked.ok) {
      return { message: checked.message };
    }
    try {
      const result = await signIn('credentials', {
        loginId: id.trim(),
        password: secret,
        redirect: false,
        callbackUrl: '/home',
      });
      if (!result || result.error || result.ok === false) {
        return { message: '로그인에 실패했습니다.' };
      }
    } catch {
      return { message: '로그인에 실패했습니다.' };
    }
    router.replace('/home');
    router.refresh();
    return { message: '' };
  }

  return (
    <Screen fluid>
      <ScreenHeader title="로그인" back={false} wide />
      <form action={formAction} className="flex w-full flex-1 flex-col px-6 py-6 lg:px-10" noValidate>
        <div className="my-auto flex w-full flex-col">
          <BrandMark />
          <div className="mt-8 flex w-full flex-col gap-4">
            <input
              name="loginId"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              placeholder="아이디"
              autoComplete="username"
              className="h-14 w-full rounded-xl border border-[#e6d8d2] bg-white px-3.5 text-[16px] leading-6 text-[#4e3b3d] outline-none placeholder:text-[#8d7266] focus-visible:border-[#e6d8d2] focus-visible:shadow-[0_0_0_3px_#f7e7db]"
            />
            <span className="flex h-14 items-center rounded-xl border border-[#e6d8d2] bg-white pr-1.5 pl-3.5 focus-within:shadow-[0_0_0_3px_#f7e7db]">
              <input
                name="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type={showPassword ? 'text' : 'password'}
                placeholder="비밀번호"
                autoComplete="current-password"
                className="min-w-0 flex-1 bg-white text-[16px] leading-6 text-[#4e3b3d] outline-none placeholder:text-[#8d7266]"
              />
              <button
                type="button"
                aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 표시'}
                className="flex size-11 items-center justify-center bg-transparent"
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff className="size-5 text-[#8d7266]" /> : <Eye className="size-5 text-[#8d7266]" />}
              </button>
            </span>
            {state.message ? (
              <p role="alert" className="text-sm leading-[22px] text-[#c4513a]">
                {state.message}
              </p>
            ) : null}
            <LoginSubmit ready={ready} />
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            <SoftCheck size="sm" checked={autoLogin} onChange={() => setAutoLogin((value) => !value)} label="자동 로그인" />
            <SoftCheck size="sm" checked={remember} onChange={() => setRemember((value) => !value)} label="아이디 기억하기" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 pt-8 text-sm leading-[22px] text-[#8d7266]">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            <Link href="/signup" className="text-[#4e3b3d]">
              회원가입
            </Link>
            <span aria-hidden>·</span>
            <Link href="/find-id">아이디 찾기</Link>
            <span aria-hidden>·</span>
            <Link href="/find-password">비밀번호 찾기</Link>
          </div>
          <Link href="/password">최초 로그인 비밀번호 변경</Link>
        </div>
      </form>
    </Screen>
  );
}

function LoginSubmit({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <PrimaryButton type="submit" enabled={ready && !pending}>
      {pending ? '로그인 중' : '로그인'}
    </PrimaryButton>
  );
}
