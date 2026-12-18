// Ponto de entrada do app web: prepara o banco no navegador e só então monta a mesma interface do desktop.
import { iniciar, OutraAbaAberta } from './iniciar';

function telaDeErro(titulo: string, detalhe: string): void {
  const root = document.getElementById('root')!;
  root.innerHTML = '';
  const caixa = document.createElement('div');
  caixa.style.cssText = 'max-width:32rem;margin:15vh auto;padding:0 1rem;font:15px system-ui,sans-serif;line-height:1.5';
  const h = document.createElement('h1');
  h.style.cssText = 'font-size:1.25rem;font-weight:600;margin-bottom:.5rem';
  h.textContent = titulo;
  const p = document.createElement('p');
  p.textContent = detalhe;
  caixa.append(h, p);
  root.append(caixa);
}

iniciar()
  .then(() => import('../renderer/src/main'))
  .catch((e) => {
    console.error(e);
    if (e instanceof OutraAbaAberta) telaDeErro('Já aberto em outra aba', `${e.message} Feche a outra aba e recarregue esta.`);
    else telaDeErro('Não foi possível abrir o Diário', e instanceof Error ? e.message : String(e));
  });
