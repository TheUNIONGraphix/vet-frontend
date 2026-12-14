import { LogoutButton } from '@/components/shell/chrome';
import { PlaceholderScreen } from '@/components/screens/live-screen';

export default function Page() {
  return (
    <PlaceholderScreen
      title="마이페이지"
      tab="me"
      leading={
        <div className="mb-4 flex justify-end lg:hidden">
          <LogoutButton className="flex min-h-11 items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#8d7266]" />
        </div>
      }
    />
  );
}
