'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleCheck } from 'lucide-react';
import { Field, PrimaryButton, Screen, ScreenHeader, SoftCheck } from '@/components/shell/chrome';

const TERMS = [
  '(필수) 수의사용 서비스 약관',
  '(필수) 개인정보 수집·이용',
  '(필수) 프로필 공개 안내',
  '(필수) 병원관리자에게 상담 실적·정산 정보 제공',
  '(필수) 면허 확인 을 위한 조회 동의',
  '(선택) 이벤트/혜택/마케팅 알림 동의',
];

function Steps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <div
      className="h-1 w-full overflow-hidden rounded-full bg-[#efe4dc]"
      role="progressbar"
      aria-label="회원가입 진행"
      aria-valuemin={1}
      aria-valuemax={3}
      aria-valuenow={current}
    >
      <div className="h-full rounded-full bg-[#4e3b3d]" style={{ width: `${(current / 3) * 100}%` }} />
    </div>
  );
}

function SignupBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full flex-1 flex-col px-6 py-6 lg:px-10">
      <div className="my-auto flex w-full flex-col">{children}</div>
    </div>
  );
}

export function SignupTermsScreen() {
  const router = useRouter();
  const [checked, setChecked] = useState<boolean[]>(TERMS.map(() => false));
  const requiredReady = checked.slice(0, 5).every(Boolean);
  const all = checked.every(Boolean);

  return (
    <Screen fluid>
      <ScreenHeader title="회원가입" wide />
      <form
        className="flex w-full flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (requiredReady) router.push('/signup/license');
        }}
      >
        <SignupBody>
          <Steps current={1} />
          <h2 className="mt-6 text-[26px] leading-9 font-bold">
            이용약관을
            <br />
            확인해주세요.
          </h2>
          <div className="mt-6">
            <SoftCheck
              block
              strong
              checked={all}
              onChange={() => setChecked(TERMS.map(() => !all))}
              label="전체 동의 (선택약관 포함)"
            />
          </div>
          <div className="mt-3 flex flex-col">
            {TERMS.map((term, index) => (
              <div key={term} className="flex items-center gap-3 py-1.5">
                <SoftCheck
                  block
                  checked={checked[index]}
                  onChange={() =>
                    setChecked((current) => current.map((value, item) => (item === index ? !value : value)))
                  }
                  label={term}
                />
                <span className="shrink-0 text-xs text-[#8d7266]">보기</span>
              </div>
            ))}
          </div>
          <div className="mt-8">
            <PrimaryButton type="submit" enabled={requiredReady}>
              동의하고 진행
            </PrimaryButton>
          </div>
        </SignupBody>
      </form>
    </Screen>
  );
}

export function SignupLicenseScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [license, setLicense] = useState('');
  const [notice, setNotice] = useState('');
  const ready = name.trim().length > 0 && license.trim().length > 0;

  return (
    <Screen fluid>
      <ScreenHeader title="회원가입" wide />
      <form
        className="flex w-full flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready || notice !== '확인되었습니다.') return;
          router.push('/signup/profile');
        }}
      >
        <SignupBody>
          <Steps current={2} />
          <h2 className="mt-6 text-xl leading-7 font-bold">면허 정보를 확인해주세요</h2>
          <div className="mt-6 flex flex-col gap-4">
            <Field label="* 성명" value={name} placeholder="성명을 입력해주세요." onChange={(event) => setName(event.target.value)} />
            <Field
              label="* 면허번호"
              value={license}
              placeholder="면허번호를 입력해주세요."
              onChange={(event) => {
                setLicense(event.target.value);
                setNotice('');
              }}
            />
          </div>
          <button
            type="button"
            className="mt-3 self-end bg-transparent text-sm text-[#8d7266]"
            onClick={() => {
              if (license === '123456789') {
                setNotice('등록된 면허번호가 있습니다. 등록된 계정이 있는지 확인해주세요.');
                return;
              }
              setNotice(license.trim() ? '확인되었습니다.' : '면허번호를 입력해주세요.');
            }}
          >
            면호번호 확인
          </button>
          {notice ? (
            <p className={`mt-3 text-sm leading-[22px] ${notice === '확인되었습니다.' ? 'text-[#4e3b3d]' : 'text-[#c4513a]'}`}>
              {notice}
            </p>
          ) : null}
          <div className="mt-8">
            <PrimaryButton type="submit" enabled={ready && notice === '확인되었습니다.'}>
              다음
            </PrimaryButton>
          </div>
        </SignupBody>
      </form>
    </Screen>
  );
}

export function SignupProfileScreen() {
  const router = useRouter();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [license, setLicense] = useState('');
  const ready = [loginId, password, phone, name, license].every((value) => value.trim().length > 0);

  return (
    <Screen fluid>
      <ScreenHeader title="회원가입" wide />
      <form
        className="flex w-full flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) router.push('/signup/done');
        }}
      >
        <SignupBody>
          <Steps current={3} />
          <h2 className="mt-6 text-xl leading-7 font-bold">사용자 정보를 등록해주세요</h2>
          <div className="mt-6 flex flex-col gap-4">
            <Field label="* 아이디" value={loginId} placeholder="Z12345" onChange={(event) => setLoginId(event.target.value)} />
            <Field
              label="* 새 비밀번호"
              type="password"
              value={password}
              placeholder="비밀번호"
              onChange={(event) => setPassword(event.target.value)}
            />
            <p className="-mt-2 text-xs leading-5 text-[#8d7266]">
              안전도 높음 · 영문, 숫자, 특수문자 조합 · 공백 불가 · 연속 또는 중복문자 사용 불가
            </p>
            <Field label="* 연락처" value={phone} placeholder="010-1234-5678" onChange={(event) => setPhone(event.target.value)} />
            <Field label="* 성명" value={name} placeholder="김길동" onChange={(event) => setName(event.target.value)} />
            <Field label="* 면허번호" value={license} placeholder="123456789" onChange={(event) => setLicense(event.target.value)} />
          </div>
          <div className="mt-8">
            <PrimaryButton type="submit" enabled={ready}>
              아이디/비밀번호 생성
            </PrimaryButton>
          </div>
        </SignupBody>
      </form>
    </Screen>
  );
}

export function SignupDoneScreen() {
  return (
    <Screen fluid>
      <ScreenHeader title="회원가입" wide />
      <div className="flex w-full flex-1 flex-col px-6 py-6 lg:px-10">
        <div className="my-auto flex w-full flex-col items-center text-center">
          <CircleCheck size={72} className="text-[#4e3b3d]" />
          <p className="mt-6 text-lg font-bold">회원가입이 완료되었습니다.</p>
          <p className="mt-2 text-sm leading-6 text-[#8d7266]">
            로그인 하시면 더욱 다양한 서비스를 제공받으실 수 있습니다.
          </p>
          <div className="mt-8 grid w-full grid-cols-2 gap-2">
            <Link
              href="/home"
              className="flex h-12 items-center justify-center rounded-xl bg-[#f7e7db] text-[15px] font-bold text-[#4e3b3d]"
            >
              홈으로
            </Link>
            <Link
              href="/"
              className="flex h-12 items-center justify-center rounded-xl bg-[#4e3b3d] text-[15px] font-bold text-white"
            >
              로그인
            </Link>
          </div>
        </div>
      </div>
    </Screen>
  );
}
