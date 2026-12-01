'use client';

import LegalPage, { CompanyBlock, ContactLine } from './LegalPage';

export default function ReturnsContent() {
  return (
    <LegalPage title="Trocas, Devoluções e Reembolso">
      <p>
        Esta política explica como desistir de uma compra, trocar um produto com defeito e receber seu dinheiro de volta,
        de acordo com o Código de Defesa do Consumidor (CDC).
      </p>

      <h2>1. Desistência da compra (direito de arrependimento)</h2>
      <ul>
        <li>
          Compras feitas <strong>pelo site, WhatsApp ou telefone</strong> podem ser canceladas em até <strong>7 dias corridos</strong>{' '}
          depois que você receber o produto, sem precisar explicar o motivo (CDC, art. 49).
        </li>
        <li>O produto deve ser devolvido com os acessórios e, se possível, na embalagem. Ele não pode ter sido usado além do necessário para conferir.</li>
        <li>A retirada do produto é combinada com a loja, sem custo para você.</li>
        <li>
          Você recebe de volta <strong>todos os valores pagos</strong>, inclusive a taxa de entrega. O reembolso é feito
          pelo mesmo meio do pagamento ou por Pix, em até 10 dias úteis depois que o produto voltar para a loja.
        </li>
        <li>No crediário, as parcelas já pagas são devolvidas e as parcelas futuras são canceladas.</li>
      </ul>

      <h2>2. Produto com defeito</h2>
      <ul>
        <li>
          Você tem <strong>90 dias</strong> para reclamar de defeito em produtos duráveis (móveis e eletrodomésticos) e{' '}
          <strong>30 dias</strong> para produtos não duráveis (CDC, art. 26). Defeitos aparentes contam a partir da entrega.
          Defeitos ocultos contam a partir de quando aparecerem.
        </li>
        <li>A loja tem até 30 dias para resolver o problema (CDC, art. 18).</li>
        <li>
          Se não for resolvido nesse prazo, você escolhe: a troca por outro produto igual em perfeito estado, a
          devolução do valor pago com correção, ou um desconto proporcional.
        </li>
        <li>Além da garantia legal, muitos produtos têm garantia do fabricante. Ela fica no manual ou no certificado do produto e soma-se à garantia legal.</li>
      </ul>

      <h2>3. Avaria na entrega</h2>
      <p>
        Confira o produto na hora da entrega. Se houver dano visível, recuse ou registre na hora e fale com a loja.
        Também atendemos reclamações feitas depois, dentro dos prazos legais.
      </p>

      <h2>4. Outras trocas</h2>
      <p>
        Trocas por gosto, cor ou tamanho em compras feitas na loja física não são obrigatórias por lei. A loja pode
        aceitar por cortesia. Consulte o atendimento.
      </p>

      <h2>5. Como pedir</h2>
      <p>Fale com a loja <ContactLine />. Informe o número do pedido, o motivo e, se for defeito, envie fotos ou vídeo.</p>
      <CompanyBlock />
    </LegalPage>
  );
}
