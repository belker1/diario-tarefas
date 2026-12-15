import { useEffect, useRef, useState } from 'react';

/** Uma ação que pode ser desfeita com Ctrl+Z. */
export interface Acao {
  descricao: string;
  desfazer: () => Promise<unknown>;
}

/** Ferramentas que as partes da tela Hoje recebem para registrar desfazer e mostrar avisos. */
export interface Ferramentas {
  registrar: (descricao: string, desfazer: () => Promise<unknown>) => void;
  avisar: (texto: string) => void;
  falhou: (erro: unknown) => void;
}

/**
 * Texto salvo automaticamente: guarda o valor local e grava depois de uma pausa na digitação,
 * ao sair do campo e ao desmontar (nada se perde ao trocar de modo).
 */
export function useTextoAutoSalvo(inicial: string, salvar: (valor: string) => unknown, atraso = 500) {
  const [valor, setValor] = useState(inicial);
  const pendente = useRef<string | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const refSalvar = useRef(salvar);
  refSalvar.current = salvar;

  const gravar = () => {
    clearTimeout(espera.current);
    if (pendente.current !== null) {
      const v = pendente.current;
      pendente.current = null;
      refSalvar.current(v);
    }
  };
  const mudar = (v: string) => {
    setValor(v);
    pendente.current = v;
    clearTimeout(espera.current);
    espera.current = setTimeout(gravar, atraso);
  };
  /** Troca o valor sem salvar (quando o banco já tem o valor novo). */
  const definir = (v: string) => {
    clearTimeout(espera.current);
    pendente.current = null;
    setValor(v);
  };

  useEffect(() => () => gravar(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return { valor, mudar, gravar, definir };
}
