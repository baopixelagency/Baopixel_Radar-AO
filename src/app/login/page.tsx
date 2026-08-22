import { Suspense } from 'react';
import { LoginForm } from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-sm py-12">
      <h1 className="font-display text-2xl font-extrabold">
        <span className="text-violet">Bao</span>
        <span className="text-orange">Pixel</span> Radar AO
      </h1>
      <p className="mt-1 mb-6 text-sm text-gris">
        Connectez-vous avec le compte utilisé pour Studio Facturation.
      </p>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
