import axios from 'axios';


export interface CodigoPedido {
  max1: string | number | null;
  max2: string | number | null;
}

// Garanta que esta parte do código exista e não esteja comentada
export interface ProximoCodigoPedido {
  idPedido: number;
  idCodigoPedido: number;
}

const headers = {
  'Content-Type': 'application/json',
  'x-api-key': 'unicoxalpha7',
};

export async function fetchCodPedido(): Promise<ProximoCodigoPedido> {
  try {
    const response = await axios.post(
      'http://unicocontato.tech:12537/executaQuery',
      {
        dbName: `${import.meta.env.VITE_DB_NAME}`,
        query: `SELECT MAX(i_codigointegracao) as max_id FROM public.in_pedido;`,
      },
      { headers },
    );

    const max_id = response.data.data?.[0]?.max_id;
    let nextId;

    if (max_id === null || max_id === undefined) {
      nextId = 1;
    } else {
      nextId = Number(max_id) + 1;
    }

    return { idPedido: nextId, idCodigoPedido: nextId };
  } catch (error) {
    console.error('❌ Erro ao buscar o próximo código de pedido:', error);
    throw new Error('Não foi possível gerar um novo código de pedido.');
  }
}
