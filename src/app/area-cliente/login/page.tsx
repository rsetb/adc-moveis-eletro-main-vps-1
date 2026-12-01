'use client';

import { useState, FormEvent } from 'react';
import { useCustomerAuth } from '@/context/CustomerAuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { User, Shield, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useData } from '@/context/DataContext';
import { maskCpf } from '@/lib/utils';

export default function CustomerLoginPage() {
  const { login, isLoading: authIsLoading } = useCustomerAuth();
  const { isLoading: dataIsLoading } = useData();
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = (e: FormEvent) => {
    e.preventDefault();
    const normalizedCpf = cpf.replace(/\D/g, ''); // Remove non-digit characters
    login(normalizedCpf, password);
  };
  
  const isLoading = authIsLoading || dataIsLoading;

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
                <div className="relative">
                    <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Sua senha de acesso"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pr-10"
                        required
                    />
                    <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        aria-pressed={showPassword}
                    >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                </div>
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
