'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleCheck, CircleSlash, Eye, EyeOff } from 'lucide-react';
import { BrandMark, Field, PrimaryButton, Screen, ScreenHeader } from '@/components/shell/chrome';

const RULES = [
  '영문, 숫자, 특수문자 3가지 조합 8자리 이상 또는 2가지 조합 10자리 이상',
  '허용가능 특수문자 (! @ # $ % ^ & * )',
  '공백 불가',
  '3자 이상의 연속 또는 중복문자 사용 불가',
];

export function FindAccountScreen({ kind }: { kind: 'id' | 'password' }) {
  const router = useRouter();
  const title = kind === 'id' ? '아이디 찾기' : '비밀번호 찾기';
  return (
    <Screen>
      <ScreenHeader title={title} />
      <div className="flex flex-1 flex-col px-6 pt-6 pb-6">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mt-4 text-sm leading-6">고객님의 정보 확인을 위해 본인인증이 필요합니다.</p>
        <p className="mt-1 text-sm leading-6 text-[#8d7266]">
          휴대폰 본인인증 완료 후 {kind === 'id' ? '아이디를' : '비밀번호를'} 확인할 수 있습니다.
        </p>
        <div className="mt-auto flex flex-col gap-3">
          <PrimaryButton
            enabled
            onClick={() => router.push(kind === 'id' ? '/find-id/done' : '/find-password/reset')}
          >
            휴대폰 인증
          </PrimaryButton>
          {kind === 'id' ? (
            <Link href="/find-id/empty" className="text-center text-sm text-[#8d7266]">
              일치하는 정보가 없을 때
            </Link>
          ) : null}
        </div>
      </div>
    </Screen>
  );
}

export function FindIdDoneScreen() {
  return (
    <Screen>
      <ScreenHeader title="아이디 찾기" />
      <div className="flex flex-col items-center px-6 pt-8 text-center">
        <BrandMark />
        <CircleCheck className="mt-8 text-[#4e3b3d]" size={72} />
        <p className="mt-4 text-base font-bold">아래 고객님의 아이디를 확인해주세요.</p>
        <div className="mt-6 w-full rounded-[22px] border border-[#e6d8d2] bg-[#fffcf9] px-4 py-5 text-sm leading-6">
          <p>가입일: 2025.12.12</p>
          <p className="font-bold">고객님의 ID는 a1234 입니다.</p>
        </div>
        <Link href="/" className="mt-8 w-full">
          <PrimaryButton enabled>로그인</PrimaryButton>
        </Link>
      </div>
    </Screen>
  );
}

export function FindIdEmptyScreen() {
  return (
    <Screen>
      <ScreenHeader title="아이디 찾기" />
      <div className="flex flex-1 flex-col items-center px-6 pt-8 text-center">
        <BrandMark />
        <CircleSlash className="mt-8 text-[#c4513a]" size={72} />
        <p className="mt-4 text-base font-bold">입력하신 정보와 일치하는 회원 정보가 없습니다.</p>
        <p className="mt-2 text-sm">
          입력된 아이디가 없으신가요?{' '}
          <Link href="/signup" className="font-bold">
            회원가입
          </Link>
        </p>
        <p className="mt-auto pb-2 text-xs text-[#8d7266]">
          * 계정정보를 찾고싶다면 고객센터(0000-0000)로 문의해주세요.
        </p>
        <Link href="/find-id" className="mb-6 w-full">
          <PrimaryButton enabled>이전단계로 돌아가기</PrimaryButton>
        </Link>
      </div>
    </Screen>
  );
}

export function PasswordResetScreen({ firstLogin = false }: { firstLogin?: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const ready = password.length >= 8 && password === confirm;

  return (
    <Screen>
      <ScreenHeader title={firstLogin ? '비밀번호 변경' : '비밀번호 찾기'} />
      <form
        className="flex flex-col px-6 pt-6 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          router.push(firstLogin ? '/find-password/done' : '/find-password/done');
        }}
      >
        {firstLogin ? <BrandMark /> : null}
        <p className="mt-6 text-base font-bold">새로운 비밀번호를 설정해주세요</p>
        <label className="mt-5 text-sm font-medium">* 새 비밀번호</label>
        <span className="mt-1.5 flex h-14 items-center rounded-xl border border-[#e6d8d2] bg-white pr-1.5 pl-3.5 focus-within:shadow-[0_0_0_3px_#f7e7db]">
          <input
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            type={show ? 'text' : 'password'}
            placeholder="새 비밀번호를 입력해 주세요."
            className="min-w-0 flex-1 bg-white text-[16px] leading-6 text-[#4e3b3d] outline-none placeholder:text-[#8d7266]"
          />
          <button type="button" className="flex size-11 items-center justify-center" onClick={() => setShow((value) => !value)}>
            {show ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        </span>
        <p className="mt-3 text-xs text-[#8d7266]">안전도</p>
        <ul className="mt-2 flex flex-col gap-1 text-xs leading-5 text-[#8d7266]">
          {RULES.map((rule) => (
            <li key={rule}>· {rule}</li>
          ))}
        </ul>
        <div className="mt-4">
          <Field
            label="* 새 비밀번호 확인"
            type={show ? 'text' : 'password'}
            value={confirm}
            placeholder="새 비밀번호를 한번 더 입력해 주세요."
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>
        <div className="mt-6">
          <PrimaryButton type="submit" enabled={ready}>
            {firstLogin ? '변경' : '확인'}
          </PrimaryButton>
        </div>
      </form>
    </Screen>
  );
}

export function PasswordDoneScreen() {
  return (
    <Screen>
      <ScreenHeader title="비밀번호 찾기" />
      <div className="flex flex-col items-center px-6 pt-16 text-center">
        <CircleCheck size={72} />
        <p className="mt-6 text-lg font-bold">새로운 비밀번호 설정이 완료되었습니다.</p>
        <p className="mt-2 text-sm text-[#8d7266]">변경된 비밀번호로 로그인을 진행해주세요.</p>
        <Link href="/" className="mt-8 w-full">
          <PrimaryButton enabled>로그인</PrimaryButton>
        </Link>
      </div>
    </Screen>
  );
}
