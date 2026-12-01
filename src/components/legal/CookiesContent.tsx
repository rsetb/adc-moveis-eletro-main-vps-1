'use client';

import Link from 'next/link';
import LegalPage, { ContactLine } from './LegalPage';

export default function CookiesContent() {
  return (
    <LegalPage title="Política de Cookies">
      <p>
        Cookies e o armazenamento local do navegador são pequenos registros que um site guarda no seu aparelho. Este site usa
        <strong> apenas os necessários para funcionar</strong>. Não usamos cookies de publicidade, de rastreamento ou
        de análise de terceiros.
      </p>

      <h2>O que guardamos no seu navegador</h2>
      <table>
        <thead>
          <tr><th scope="col">Nome</th><th scope="col">Tipo</th><th scope="col">Para que serve</th><th scope="col">Duração</th></tr>
        </thead>
        <tbody>
          <tr><td>customer_session</td><td>Cookie (essencial)</td><td>Mantém você conectado na Área do Cliente com segurança</td><td>7 dias ou até sair</td></tr>
          <tr><td>session</td><td>Cookie (essencial)</td><td>Login da equipe da loja no painel administrativo</td><td>7 dias ou até sair</td></tr>
          <tr><td>Carrinho</td><td>Armazenamento local</td><td>Guarda os produtos do carrinho enquanto você navega</td><td>Até finalizar ou esvaziar</td></tr>
          <tr><td>customer</td><td>Armazenamento local</td><td>Mostra seu nome e seus dados na Área do Cliente depois do login</td><td>Até sair da conta</td></tr>
          <tr><td>Aviso de entrega</td><td>Armazenamento da sessão</td><td>Evita mostrar o aviso de taxa de entrega mais de uma vez</td><td>Até fechar o navegador</td></tr>
          <tr><td>Aviso de cookies</td><td>Armazenamento local</td><td>Lembra que você já viu este aviso</td><td>12 meses</td></tr>
        </tbody>
      </table>
      <p>
        Por serem estritamente necessários ao funcionamento do site e ao serviço que você pediu, esses registros não
        dependem de consentimento. Mesmo assim, avisamos sobre eles no primeiro acesso.
      </p>

      <h2>Como apagar</h2>
      <p>
        Você pode apagar cookies e dados de sites nas configurações do navegador. Se fizer isso, o carrinho será
        esvaziado e você precisará entrar de novo na Área do Cliente.
      </p>

      <h2>Mais informações</h2>
      <p>
        Veja a <Link href="/politica-de-privacidade">Política de Privacidade</Link> ou fale com a loja <ContactLine />.
      </p>
    </LegalPage>
  );
}
