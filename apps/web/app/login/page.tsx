import Account from '../account/form';
export const metadata = { title: 'Đăng nhập • LingoStep' };
export default async function Login({ searchParams }: PageProps<'/login'>) {
  const { registered, reset, error } = await searchParams;
  return (
    <Account
      reset={reset === '1'}
      registered={registered === '1'}
      error={typeof error === 'string' ? error : ''}
    />
  );
}
