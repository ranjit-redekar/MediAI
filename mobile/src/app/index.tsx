import { Redirect } from 'expo-router';
import { useSession } from '@/context/SessionContext';

export default function Index() {
  const { role } = useSession();
  return <Redirect href={role.shell === 'patient' ? '/home' : '/queue'} />;
}
