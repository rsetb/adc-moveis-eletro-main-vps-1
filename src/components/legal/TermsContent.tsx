'use client';

import Link from 'next/link';
import LegalPage, { CompanyBlock, ContactLine, useCompanyInfo } from './LegalPage';

export default function TermsContent() {
  const c = useCompanyInfo();
  return (
    <LegalPage title="Termos de Uso e Condições de Compra">
      <p>
        Ao usar este site e fazer pedidos, você concorda com estes termos. Eles seguem o Código de Defesa do Consumidor
        (Lei 8.078/1990) e o Decreto 7.962/2013, que regula o comércio eletrônico. Nada aqui retira direitos que a lei garante a você.
      </p>

      <h2>1. Quem somos</h2>
      <CompanyBlock />

      <h2>2. Como funciona a compra pelo site</h2>
      <ul>
        <li>Você escolhe os produtos, informa seus dados e envia o pedido.</li>
        <li>
          O pedido enviado pelo site é uma <strong>solicitação</strong>. A loja confirma estoque, prazo e valor da entrega
          com você pelo WhatsApp. A compra fica confirmada quando a loja aprova o pedido.
        </li>
        <li>Se um item ficar indisponível, avisamos você antes de confirmar e não há cobrança por ele.</li>
        <li>Você recebe o resumo do pedido na tela e no WhatsApp, e pode acompanhá-lo na Área do Cliente.</li>
      </ul>

      <h2>3. Preços, ofertas e imagens</h2>
      <ul>
        <li>Os preços estão em reais e valem para o momento do pedido. Ofertas valem até a data informada ou enquanto houver estoque, quando isso estiver indicado.</li>
        <li>Se houver um erro de preço evidente (por exemplo, um valor muito abaixo do normal por erro de digitação), avisaremos você antes de confirmar. Você poderá seguir com o preço correto ou cancelar, sem custo.</li>
        <li>Fotos podem ter pequenas diferenças de cor e acabamento em relação ao produto real. As medidas e características que valem são as da descrição.</li>
      </ul>

      <h2>4. Formas de pagamento e crediário</h2>
      <ul>
        <li>Aceitamos as formas de pagamento mostradas no checkout: crediário próprio, Pix, dinheiro e cartão (na entrega ou na loja, conforme combinado).</li>
        <li>O crediário depende de análise de cadastro e crédito. Antes de confirmar, a loja informa o número de parcelas, o valor de cada uma, as datas de vencimento e o valor total.</li>
        <li>Parcelas pagas em atraso podem ter multa de até 2% e juros de mora, conforme o contrato ou carnê (CDC, art. 52). Você pode antecipar parcelas com redução proporcional dos juros, quando houver.</li>
      </ul>

      <h2>5. Entrega</h2>
      <ul>
        <li>A entrega é feita pela equipe da loja nas regiões atendidas. Algumas regiões têm taxa de entrega, avisada antes de você finalizar a compra.</li>
        <li>O prazo é combinado no atendimento, depois da confirmação do pedido.</li>
        <li>Confira o produto na entrega. Se houver avaria aparente, registre na hora e fale com a loja.</li>
        <li>Se houver alguma limitação na entrega (por exemplo, o entregador não subir escadas), ela é informada antes da compra.</li>
      </ul>

      <h2>6. Trocas, devoluções e arrependimento</h2>
      <p>
        Você pode desistir da compra feita pelo site ou WhatsApp em até 7 dias depois de receber o produto. Veja todas as
        regras na <Link href="/trocas-e-devolucoes">Política de Trocas, Devoluções e Reembolso</Link>.
      </p>

      <h2>7. Área do Cliente</h2>
      <ul>
        <li>O acesso é pessoal, com CPF e senha. Não compartilhe sua senha.</li>
        <li>Se suspeitar que alguém acessou sua conta, avise a loja para trocarmos a senha.</li>
      </ul>

      <h2>8. Uso do site</h2>
      <ul>
        <li>Não é permitido usar o site para fraudes, pedidos falsos, cadastro com dados de outra pessoa ou tentativa de acessar áreas restritas.</li>
        <li>Textos, marca e layout do site pertencem à loja ou a seus fornecedores e não podem ser copiados para fins comerciais sem autorização.</li>
      </ul>

      <h2>9. Privacidade</h2>
      <p>
        O uso dos seus dados segue a <Link href="/politica-de-privacidade">Política de Privacidade</Link>.
      </p>

      <h2>10. Atendimento e reclamações</h2>
      <p>
        Fale com a loja <ContactLine />. Se não resolvermos, você também pode procurar o Procon da sua cidade ou a
        plataforma <a href="https://www.consumidor.gov.br" target="_blank" rel="noopener noreferrer">consumidor.gov.br</a>.
      </p>

      <h2>11. Foro</h2>
      <p>
        Fica eleito o foro do domicílio do consumidor para resolver qualquer questão relacionada a estes termos
        (CDC, art. 101, I).
      </p>
    </LegalPage>
  );
}
