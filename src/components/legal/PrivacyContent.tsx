'use client';

import Link from 'next/link';
import LegalPage, { CompanyBlock, ContactLine, useCompanyInfo } from './LegalPage';
import { useSettings } from '@/context/SettingsContext';

export default function PrivacyContent() {
  const c = useCompanyInfo();
  const { settings } = useSettings();
  // Mesmo prazo e mesmos limites usados para apagar a lixeira (pending-orders.ts).
  const rawDays = Number(settings?.solicitationsTrashRetentionDays);
  const trashDays = Number.isFinite(rawDays) && rawDays > 0 ? Math.min(Math.max(Math.trunc(rawDays), 1), 365) : 30;
  return (
    <LegalPage title="Política de Privacidade">
      <p>
        Esta política explica quais dados pessoais {c.storeName} coleta neste site, para que usa, com quem compartilha,
        por quanto tempo guarda e como você pode exercer seus direitos, conforme a Lei Geral de Proteção de Dados
        (Lei nº 13.709/2018 — LGPD).
      </p>

      <h2>1. Quem é o controlador dos dados</h2>
      <CompanyBlock />
      {c.privacyOfficer && (
        <p><strong>Encarregado pelo tratamento de dados (LGPD, art. 41):</strong> {c.privacyOfficer}.</p>
      )}
      <p>Contato para assuntos de privacidade: <ContactLine />.</p>

      <h2>2. Quais dados coletamos</h2>
      <h3>Quando você faz um pedido</h3>
      <ul>
        <li><strong>Identificação:</strong> nome completo e CPF.</li>
        <li><strong>Contato:</strong> telefone/WhatsApp e, se você quiser informar, e-mail.</li>
        <li><strong>Entrega:</strong> CEP, endereço, número, complemento, bairro, cidade, estado e observações de entrega.</li>
        <li><strong>Pedido:</strong> produtos, valores, forma de pagamento e parcelamento escolhidos.</li>
      </ul>
      <h3>Se você compra no crediário</h3>
      <ul>
        <li>Histórico de compras, parcelas, pagamentos e eventuais atrasos com a loja, usados para análise e acompanhamento do crédito.</li>
      </ul>
      <h3>Na Área do Cliente</h3>
      <ul>
        <li>CPF e senha. A senha é guardada de forma criptografada (hash) — nem a equipe da loja consegue lê-la.</li>
        <li>No primeiro acesso, a senha inicial (números do CPF) precisa ser trocada por uma senha criada por você.</li>
      </ul>
      <h3>Quando você fala com a loja pelo WhatsApp</h3>
      <ul>
        <li>
          A loja pode guardar no sistema a conversa de atendimento com você (mensagens e arquivos enviados, como fotos,
          comprovantes e documentos), para registrar o que foi combinado sobre a compra, a entrega, trocas e o crediário.
        </li>
        <li>
          Só a gerência e a equipe que atende você têm acesso. Você pode pedir uma cópia ou a exclusão da conversa pelos
          canais de contato, salvo o que precisarmos guardar para cumprir a lei ou nos defender (veja os itens 5 e 6).
        </li>
      </ul>
      <h3>Dados técnicos</h3>
      <ul>
        <li>
          Informações que o navegador envia automaticamente (como endereço IP, data e hora de acesso e tipo de navegador)
          podem ficar registradas nos registros do servidor por segurança. O Marco Civil da Internet (Lei 12.965/2014, art. 15)
          exige a guarda dos registros de acesso por 6 meses.
        </li>
        <li>
          Armazenamento local do navegador para o carrinho e o login. Veja a <Link href="/politica-de-cookies">Política de Cookies</Link>.
        </li>
      </ul>
      <p>
        <strong>Não usamos</strong> ferramentas de rastreamento de terceiros (como Google Analytics ou Pixel do Facebook)
        nem vendemos seus dados.
      </p>

      <h2>3. Para que usamos e com qual base legal</h2>
      <table>
        <thead>
          <tr><th scope="col">Finalidade</th><th scope="col">Base legal (LGPD, art. 7º)</th></tr>
        </thead>
        <tbody>
          <tr><td>Registrar e confirmar seu pedido, entregar os produtos e falar com você sobre a compra</td><td>Execução de contrato (inciso V)</td></tr>
          <tr><td>Analisar, conceder e acompanhar o crediário</td><td>Proteção do crédito (inciso X) e execução de contrato (inciso V)</td></tr>
          <tr><td>Emitir documentos fiscais e cumprir obrigações legais e regulatórias</td><td>Cumprimento de obrigação legal (inciso II)</td></tr>
          <tr><td>Cobrança de parcelas em aberto</td><td>Execução de contrato (inciso V) e exercício regular de direitos (inciso VI)</td></tr>
          <tr><td>Guardar conversas de atendimento pelo WhatsApp como registro do que foi combinado</td><td>Execução de contrato (inciso V) e exercício regular de direitos (inciso VI)</td></tr>
          <tr><td>Segurança do site, prevenção a fraudes e registros de acesso</td><td>Legítimo interesse (inciso IX) e obrigação legal (inciso II)</td></tr>
        </tbody>
      </table>
      <p>
        Não enviamos ofertas por WhatsApp ou e-mail sem você pedir. Se um dia isso acontecer, será com seu
        consentimento, que você poderá retirar a qualquer momento.
      </p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Somente o necessário para concluir sua compra:</p>
      <ul>
        <li><strong>WhatsApp (Meta):</strong> ao finalizar, o resumo do pedido com seus dados é enviado por você ao WhatsApp da loja. Esse envio segue também a política de privacidade do WhatsApp.</li>
        <li><strong>ViaCEP:</strong> quando você digita o CEP, ele é consultado no serviço público ViaCEP para preencher o endereço. Só o CEP é enviado.</li>
        <li><strong>Instituições de pagamento e bancos:</strong> para gerar e confirmar cobranças por Pix ou boleto, quando você escolhe essas formas de pagamento.</li>
        <li><strong>Provedor de hospedagem:</strong> empresa que mantém os servidores onde o site e o banco de dados funcionam.</li>
        <li><strong>Autoridades:</strong> quando houver obrigação legal ou ordem judicial.</li>
      </ul>
      <p>
        Algumas imagens de produtos podem ser carregadas de servidores de fabricantes ou fornecedores. Nesses casos o seu
        navegador se conecta a eles para baixar a imagem, o que expõe dados técnicos como o endereço IP.
      </p>

      <h2>5. Por quanto tempo guardamos</h2>
      <ul>
        <li><strong>Pedidos enviados pelo site e ainda não analisados pela loja:</strong> apagados automaticamente após 7 dias.</li>
        <li><strong>Pedidos recusados pela loja:</strong> ficam numa lixeira por {trashDays} dias, para conferência, e depois são apagados.</li>
        <li><strong>Conversas de atendimento pelo WhatsApp:</strong> pelo mesmo prazo do pedido ou do crediário a que se referem.</li>
        <li><strong>Pedidos e cadastro de clientes:</strong> enquanto houver relação com a loja e, depois, pelo prazo de 5 anos, para defesa em eventuais reclamações (Código de Defesa do Consumidor, art. 27) e obrigações fiscais.</li>
        <li><strong>Crediário:</strong> enquanto houver parcelas em aberto e pelos prazos legais de cobrança e prescrição.</li>
        <li><strong>Registros de acesso ao site:</strong> 6 meses (Marco Civil da Internet).</li>
      </ul>
      <p>Depois desses prazos, os dados são apagados ou anonimizados.</p>

      <h2>6. Seus direitos</h2>
      <p>Pela LGPD (art. 18), você pode pedir a qualquer momento:</p>
      <ul>
        <li>confirmação de que tratamos seus dados e acesso a eles;</li>
        <li>correção de dados incompletos, errados ou desatualizados;</li>
        <li>anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desacordo com a lei;</li>
        <li>portabilidade dos dados;</li>
        <li>eliminação dos dados tratados com base em consentimento;</li>
        <li>informação sobre com quem compartilhamos;</li>
        <li>revisão de decisões tomadas apenas de forma automatizada, como a aprovação de crédito.</li>
      </ul>
      <p>
        Para exercer seus direitos, entre em contato <ContactLine />. Podemos pedir uma confirmação de identidade antes
        de atender, para proteger seus dados. Respondemos em até 15 dias. Dados que a lei nos obriga a manter (como os fiscais) só são apagados depois do prazo legal.
      </p>
      <p>
        Se não ficar satisfeito, você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em{' '}
        <a href="https://www.gov.br/anpd" target="_blank" rel="noopener noreferrer">gov.br/anpd</a>.
      </p>

      <h2>7. Segurança</h2>
      <p>
        Usamos conexão criptografada (HTTPS), senhas guardadas com hash, login por cookie protegido e acesso restrito
        da equipe ao sistema, com registro das ações. Nenhum sistema é 100% invulnerável. Se acontecer um incidente que
        possa causar risco ou dano relevante, avisaremos você e a ANPD, como exige a lei.
      </p>

      <h2>8. Menores de idade</h2>
      <p>As compras no site e no crediário são destinadas a maiores de 18 anos.</p>

      <h2>9. Alterações</h2>
      <p>
        Esta política pode ser atualizada. A data da última atualização fica no topo da página. Mudanças importantes
        serão avisadas no site.
      </p>
    </LegalPage>
  );
}
