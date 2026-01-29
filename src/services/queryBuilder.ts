import { Budget } from './googleSheetsService';

// Modifique a função para aceitar 'idPedido' como parâmetro
export function buildPedidoQuery(
  budget: Budget,
  total: number,
  idPedido: number,
): string {
  const now = new Date().toISOString();

  // Adicione 'i_codigointegracao' à lista de colunas e '${idPedido}' aos valores
  if (budget.hasDelivery) {
    return `
      INSERT INTO public.in_pedido (
        i_codigointegracao, io_statusintegracao, di_statusintegracao, i_retiradaloja,
        i_valortotal, di_valortotal, i_dataemissaopedido, i_formapagamento,
        i_tipoentrega, i_vendafinalizadaexternamente, di_vendafinalizadaexternamente,
        i_statuspedido, i_logradouroentrega, i_bairroentrega, i_numeroentrega,
        i_estadoentrega, i_cidadeentrega, i_taxaentrega
      ) VALUES (
        ${idPedido}, 'N', '${now}', true,
        ${total}, '${now}', '${now}', '${budget.paymentMethod}',
        'A', false, '${now}', 'B',
        '${budget.street}', '${budget.neighborhood}', '${budget.number}',
        '${budget.state}', '${budget.city}', '${budget.taxEntrega ?? '0'}'
      ) RETURNING i_codigointegracao;
    `.trim();
  }

  // Faça o mesmo para a versão sem delivery
  return `
    INSERT INTO public.in_pedido (
      i_codigointegracao, io_statusintegracao, di_statusintegracao, i_retiradaloja,
      i_valortotal, di_valortotal, i_dataemissaopedido, i_formapagamento,
      i_tipoentrega, i_vendafinalizadaexternamente, di_vendafinalizadaexternamente,
      i_statuspedido
    ) VALUES (
      ${idPedido}, 'N', '${now}', true,
      ${total}, '${now}', '${now}', '${budget.paymentMethod}',
      'A', false, '${now}', 'B'
    ) RETURNING i_codigointegracao;
  `.trim();
}

// A função buildItensQuery não precisa de alterações.
export function buildItensQuery(
  budgetItems: Budget[],
  idPedido: number,
): string {
  // ...código existente...
  const values = budgetItems.map((item) => {
    const desconto = item.discount > 0 ? item.discount / 100 : 0;
    const valorUnitarioBruto = item.o_precovenda;
    const valorUnitarioLiquido = +(valorUnitarioBruto * (1 - desconto)).toFixed(
      2,
    );
    const valorTotal = +(valorUnitarioLiquido * item.quantity).toFixed(2);

    // Adicione o idPedido no início para preencher a nova coluna
    return `(${idPedido}, ${idPedido}, ${item.o_id}, ${valorUnitarioBruto}, ${valorUnitarioLiquido}, ${item.quantity}, ${valorTotal})`;
  });

  // Adicione a coluna i_codigointegracao na lista
  return `
    INSERT INTO public.in_itempedido (
      i_codigointegracao, i_codigopedidointegracao, i_idoutembalagem,
      i_valorunitariobruto, i_valorunitarioliquido, i_quantidade, i_valortotal
    ) VALUES
    ${values.join(',\n    ')};
  `.trim();
}
