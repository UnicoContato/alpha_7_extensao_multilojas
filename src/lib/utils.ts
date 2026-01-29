import type { Budget } from "@/services/googleSheetsService";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface AddressInfo {
  street?: string;
  number?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  cep?: string;
}

interface PaymentMethodData {
  paymentMethod: "Pix" | "Crédito" | "Débito";
}

export function formatBudgetMessage(
  budgetItems: Budget[],
  addressInfo: AddressInfo | null,
  data: PaymentMethodData
): string {
  let message = `\n\n📋 *Orçamento*\n\n`;

  if (addressInfo) {
    message += `🏠 *Endereço de Entrega:*\n`;
    message += `${addressInfo.street || "Não informado"}, ${
      addressInfo.number || "S/N"
    }\n`;
    message += `${addressInfo.neighborhood || "Não informado"}\n`;
    message += `${addressInfo.city || "Não informado"} - ${
      addressInfo.state || "Não informado"
    }\n`;
    message += `CEP: ${addressInfo.cep || "Não informado"}\n\n`;
  }

  // Detalhes dos produtos
  message += `🛍️ *Itens do Orçamento:*\n`;

  let totalGeral = 0;
  budgetItems.forEach((item, index) => {
    const precoUnitario = Number( item.o_precovenda|| item.o_precovenda) || 0;
    const quantidade = Number(item.quantity) || 0;
    const descontoPercentual = Number(item.discount) || 0;
    const descontoValor = precoUnitario * (descontoPercentual / 100);
    const subtotal = Number(item.total) || precoUnitario * quantidade;

    message += `\n*${index + 1}. ${item.o_descricao}*\n`;
    message += `Quantidade: ${quantidade}\n`;
    message += `Preço Unitário: R$ ${precoUnitario.toFixed(2)}\n`;
    message += `Desconto: ${descontoPercentual}% (R$ ${descontoValor.toFixed(2)})\n`;
    message += `Subtotal: R$ ${subtotal.toFixed(2)}\n`;

    totalGeral += subtotal;
  });

  // Resumo final
  message += `\n💰 *Resumo:*\n\n`;
  message += `Total Geral: R$ ${totalGeral.toFixed(2)}\n`;
  message += `Método de Pagamento: ${data.paymentMethod}\n`;
  message += `Entrega: ${
    budgetItems[0].hasDelivery === true ? "Com Entrega" : "Sem Entrega"
  }`;

  return message;
}

export function formatCPF(cpf: string): string {
  const numericCpf = cpf.replace(/\D/g, '');
  return numericCpf
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}