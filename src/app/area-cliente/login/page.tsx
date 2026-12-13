'use client';

import { useState, FormEvent } from 'react';
import { useCustomerAuth } from '@/context/CustomerAuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { User, KeyRound, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useData } from '@/context/DataContext';
import { maskCpf } from '@/lib/utils';

function PasswordInput({
  id, value, onChange, autoComplete, placeholder, describedBy,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  placeholder: string;
  describedBy?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-10"
        aria-describedby={describedBy}
        required
      />
      <button
        type="button"
        onClick={() => setShow(v => !v)}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
        aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={show}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export default function CustomerLoginPage() {
  const { login, changeInitialPassword, isLoading: authIsLoading } = useCustomerAuth();
  const { isLoading: dataIsLoading } = useData();
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // Etapa 2: quem entrou com a senha inicial cria uma senha nova.
  const [mustChange, setMustChange] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changeError, setChangeError] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await login(cpf.replace(/\D/g, ''), password);
      if (result === 'mustChangePassword') {
        setMustChange(true);
        setPassword('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setChangeError(null);
    if (newPassword !== confirmPassword) {
      setChangeError('As duas senhas não são iguais.');
      return;
    }
    setBusy(true);
    try {
      const error = await changeInitialPassword(newPassword);
      if (error) {
        setChangeError(error);
        if (/sessão expirada/i.test(error)) setMustChange(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const isLoading = authIsLoading || dataIsLoading || busy;

  if (mustChange) {
    return (
      <main className="flex items-center justify-center min-h-screen bg-muted/30">
        <Card className="w-full max-w-sm shadow-xl">
          <CardHeader className="text-center">
            <KeyRound className="mx-auto h-12 w-12 text-primary mb-4" aria-hidden="true" />
            <CardTitle className="text-2xl">Crie sua senha</CardTitle>
            <CardDescription>
              Você entrou com a senha inicial (números do CPF). Para proteger seus dados, crie uma senha nova antes de continuar.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleChangePassword}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">Nova senha</Label>
                <PasswordInput
                  id="new-password"
                  value={newPassword}
                  onChange={setNewPassword}
                  autoComplete="new-password"
                  placeholder="Pelo menos 6 caracteres"
                  describedBy="password-rules"
                />
                <p id="password-rules" className="text-xs text-muted-foreground">
                  Pelo menos 6 caracteres. Não use números do seu CPF.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Repita a nova senha</Label>
                <PasswordInput
                  id="confirm-password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  autoComplete="new-password"
                  placeholder="Digite de novo"
                />
              </div>
              {changeError && (
                <p role="alert" className="text-sm font-medium text-destructive">{changeError}</p>
              )}
            </CardContent>
            <CardFooter className="flex-col gap-4">
              <Button type="submit" className="w-full" disabled={isLoading}>
                {busy ? 'Salvando...' : 'Salvar senha e entrar'}
              </Button>
              <Button type="button" variant="link" size="sm" className="text-muted-foreground" onClick={() => setMustChange(false)}>
                Voltar
              </Button>
            </CardFooter>
          </form>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex items-center justify-center min-h-screen bg-muted/30">
      <Card className="w-full max-w-sm shadow-xl">
        <CardHeader className="text-center">
          <User className="mx-auto h-12 w-12 text-primary mb-4" aria-hidden="true" />
          <CardTitle className="text-2xl">Área do Cliente</CardTitle>
          <CardDescription>Acesse seus pedidos e informações.</CardDescription>
        </CardHeader>
        <form onSubmit={handleLogin}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cpf">CPF</Label>
              <Input
                id="cpf"
                type="text"
                autoComplete="username"
                placeholder="000.000.000-00"
                value={cpf}
                onChange={(e) => setCpf(maskCpf(e.target.value))}
                inputMode="numeric"
                maxLength={14}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <PasswordInput
                id="password"
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
                placeholder="Sua senha de acesso"
              />
            </div>
          </CardContent>
          <CardFooter className="flex-col gap-4">
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Carregando...' : 'Entrar'}
            </Button>
            <p className="text-xs text-center text-muted-foreground">
              Esqueceu a senha? Fale com a loja pelo WhatsApp. Veja como cuidamos dos seus dados na{' '}
              <Link href="/politica-de-privacidade" className="text-primary underline">Política de Privacidade</Link>.
            </p>
            <Button variant="link" size="sm" className="text-muted-foreground" asChild>
              <Link href="/">Voltar para a loja</Link>
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
