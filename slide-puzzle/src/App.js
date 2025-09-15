import React, { useState, useRef } from "react";

/*
  App.js - Slide Puzzle (8-puzzle) em React
  - Dois tabuleiros lado a lado:
    * Esquerda: TABULEIRO ALVO (embaralhado) - **imutável** exceto pelo botão "Embaralhar alvo".
    * Direita: TABULEIRO DO JOGADOR - o usuário pode mover manualmente as peças pra tentar igualar o alvo.
  - Botão "Resolver automático" busca um caminho (A* ou Gulosa) do estado atual do jogador até o alvo,
    anima cada movimento no tabuleiro do jogador e gera um relatório por extenso (passo a passo) abaixo.
  - Funções e variáveis nomeadas em português.
*/

const TAMANHO = 3; // 3x3
const N = TAMANHO * TAMANHO;

// --- Utilitários ---
function objetivoPadrao() {
  const a = [];
  for (let i = 1; i <= N - 1; i++) a.push(i);
  a.push(0);
  return a;
}

function chaveEstado(e) {
  return e.join(",");
}

function copiar(e) {
  return e.slice();
}

// Gera vizinhos (estados possíveis) e descreve a ação em português
function obterVizinhos(estado) {
  const vazio = estado.indexOf(0);
  const r = Math.floor(vazio / TAMANHO), c = vazio % TAMANHO;
  const direcoes = [
    {dr: -1, dc: 0, nome: "cima"},
    {dr: 1, dc: 0, nome: "baixo"},
    {dr: 0, dc: -1, nome: "esquerda"},
    {dr: 0, dc: 1, nome: "direita"},
  ];
  const res = [];
  for (const d of direcoes) {
    const nr = r + d.dr, nc = c + d.dc;
    if (nr >= 0 && nr < TAMANHO && nc >= 0 && nc < TAMANHO) {
      const idx = nr * TAMANHO + nc;
      const novo = copiar(estado);
      // a peça que se move é aquela que ocupava idx
      const peca = novo[idx];
      novo[vazio] = novo[idx];
      novo[idx] = 0;
      res.push({estado: novo, acao: `peça ${peca} movida para ${d.nome}`, peca: peca, direcao: d.nome});
    }
  }
  return res;
}

// Embaralha a partir do objetivo (gera sempre solucionável)
function embaralharAPartirDoObjetivo(objetivo, passos = 30) {
  let s = copiar(objetivo);
  for (let i = 0; i < passos; i++) {
    const viz = obterVizinhos(s);
    s = viz[Math.floor(Math.random() * viz.length)].estado;
  }
  return s;
}

// Checa paridade de inversões (necessário para 8-puzzle - os dois estados devem ter mesma paridade)
function inversoes(arr) {
  const a = arr.filter(x => x !== 0);
  let inv = 0;
  for (let i = 0; i < a.length; i++) for (let j = i+1; j < a.length; j++) if (a[i] > a[j]) inv++;
  return inv;
}

function ehSolucionavel(estadoA, estadoB) {
  return (inversoes(estadoA) % 2) === (inversoes(estadoB) % 2);
}

// Heurísticas
function heuristicaManhattan(estado, objetivo) {
  const pos = new Map();
  for (let i = 0; i < objetivo.length; i++) pos.set(objetivo[i], i);
  let soma = 0;
  for (let i = 0; i < estado.length; i++) {
    const v = estado[i];
    if (v === 0) continue;
    const gidx = pos.get(v);
    soma += Math.abs(Math.floor(i / TAMANHO) - Math.floor(gidx / TAMANHO)) + Math.abs((i % TAMANHO) - (gidx % TAMANHO));
  }
  return soma;
}

function heuristicaPecasFora(estado, objetivo) {
  let cnt = 0;
  for (let i = 0; i < estado.length; i++) if (estado[i] !== 0 && estado[i] !== objetivo[i]) cnt++;
  return cnt;
}

function criarHeuristica(nivel, baseFn, objetivo) {
  if (nivel === 1) return (s) => baseFn(s, objetivo);
  // nível 2: olhar 1 passo à frente -> h2(s) = min_{s' ∈ N(s)} (h(s') + 1), e usa o mínimo entre h(s) e esse valor
  return (s) => {
    const h0 = baseFn(s, objetivo);
    const viz = obterVizinhos(s);
    if (viz.length === 0) return h0;
    let m = Infinity;
    for (const v of viz) {
      const h = baseFn(v.estado, objetivo) + 1; // custo 1 para atingir v
      if (h < m) m = h;
    }
    return Math.min(h0, m);
  };
}

// Min-heap simples
class FilaPrioridade {
  constructor(comparador) {
    this.arr = [];
    this.comp = comparador;
  }
  push(x) { this.arr.push(x); this.siftUp(this.arr.length-1); }
  pop() {
    if (this.arr.length === 0) return null;
    const top = this.arr[0];
    const last = this.arr.pop();
    if (this.arr.length > 0) { this.arr[0] = last; this.siftDown(0); }
    return top;
  }
  size() { return this.arr.length; }
  siftUp(i) {
    const a = this.arr;
    while (i > 0) {
      const p = Math.floor((i-1)/2);
      if (this.comp(a[i], a[p]) < 0) { [a[i], a[p]] = [a[p], a[i]]; i = p; } else break;
    }
  }
  siftDown(i) {
    const a = this.arr; const n = a.length;
    while (true) {
      let l = 2*i+1, r = 2*i+2, m = i;
      if (l < n && this.comp(a[l], a[m]) < 0) m = l;
      if (r < n && this.comp(a[r], a[m]) < 0) m = r;
      if (m !== i) { [a[i], a[m]] = [a[m], a[i]]; i = m; } else break;
    }
  }
}

// A* (retorna caminho de estados + ações)
function resolverAEstrela(inicio, objetivo, heuristicaFn, maxNos = 300000) {
  const chaveObjetivo = chaveEstado(objetivo);
  const h0 = heuristicaFn(inicio);
  const aberto = new FilaPrioridade((a,b) => (a.g + a.h) - (b.g + b.h) || a.h - b.h);
  aberto.push({estado: inicio, g: 0, h: h0, key: chaveEstado(inicio), parent: null, acao: null});
  const melhorG = new Map();
  let visitados = 0;
  const t0 = performance.now();

  while (aberto.size() > 0) {
    const no = aberto.pop();
    visitados++;
    if (no.key === chaveObjetivo) {
      const t1 = performance.now();
      // reconstruir caminho
      const estados = [];
      const acoes = [];
      let cur = no;
      while (cur) { estados.push(cur.estado); if (cur.acao) acoes.push(cur.acao); cur = cur.parent; }
      estados.reverse(); acoes.reverse();
      return {sucesso:true, estados, acoes, visitados, tempoMs: t1 - t0};
    }
    if (visitados > maxNos) break;
    if (melhorG.has(no.key) && melhorG.get(no.key) <= no.g) continue;
    melhorG.set(no.key, no.g);
    const viz = obterVizinhos(no.estado);
    for (const v of viz) {
      const g2 = no.g + 1;
      const key2 = chaveEstado(v.estado);
      if (melhorG.has(key2) && melhorG.get(key2) <= g2) continue;
      const h2 = heuristicaFn(v.estado);
      aberto.push({estado: v.estado, g: g2, h: h2, key: key2, parent: no, acao: v.acao});
    }
  }
  const t1 = performance.now();
  return {sucesso:false, visitados, tempoMs: t1 - t0};
}

// Busca gulosa (apenas h)
function resolverGulosa(inicio, objetivo, heuristicaFn, maxNos = 300000) {
  const chaveObjetivo = chaveEstado(objetivo);
  const aberto = new FilaPrioridade((a,b) => a.h - b.h || a.g - b.g);
  aberto.push({estado: inicio, g: 0, h: heuristicaFn(inicio), key: chaveEstado(inicio), parent: null, acao: null});
  const fechado = new Set();
  let visitados = 0;
  const t0 = performance.now();

  while (aberto.size() > 0) {
    const no = aberto.pop();
    visitados++;
    if (no.key === chaveObjetivo) {
      const t1 = performance.now();
      const estados = []; const acoes = [];
      let cur = no; while (cur) { estados.push(cur.estado); if (cur.acao) acoes.push(cur.acao); cur = cur.parent; }
      estados.reverse(); acoes.reverse();
      return {sucesso:true, estados, acoes, visitados, tempoMs: t1 - t0};
    }
    if (visitados > maxNos) break;
    if (fechado.has(no.key)) continue;
    fechado.add(no.key);
    const viz = obterVizinhos(no.estado);
    for (const v of viz) {
      const key2 = chaveEstado(v.estado);
      if (fechado.has(key2)) continue;
      aberto.push({estado: v.estado, g: no.g + 1, h: heuristicaFn(v.estado), key: key2, parent: no, acao: v.acao});
    }
  }
  const t1 = performance.now();
  return {sucesso:false, visitados, tempoMs: t1 - t0};
}

// --- Componente React ---
export default function App() {
  const alvoPadrao = objetivoPadrao();
  const [tabuleiroAlvo, setTabuleiroAlvo] = useState(() => embaralharAPartirDoObjetivo(alvoPadrao, 30));
  const [tabuleiroJogador, setTabuleiroJogador] = useState(() => objetivoPadrao());
  const [heuristicaEscolhida, setHeuristicaEscolhida] = useState("manhattan");
  const [nivelHeuristica, setNivelHeuristica] = useState(1);
  const [algoritmo, setAlgoritmo] = useState("astar");
  const [animando, setAnimando] = useState(false);
  const [relatorio, setRelatorio] = useState([]);
  const [estatisticas, setEstatisticas] = useState(null);
  const animRef = useRef(null);

  function embaralharAlvo() {
    const novoAlvo = embaralharAPartirDoObjetivo(objetivoPadrao(), 30 + Math.floor(Math.random()*30));
    setTabuleiroAlvo(novoAlvo);
    // opcional: resetar tabuleiro do jogador para objetivo padrao (pode ser útil)
    setTabuleiroJogador(objetivoPadrao());
    setRelatorio([]);
    setEstatisticas(null);
  }

  function podeMover(tab, idx) {
    const vazio = tab.indexOf(0);
    const xr = Math.floor(vazio / TAMANHO), xc = vazio % TAMANHO;
    const r = Math.floor(idx / TAMANHO), c = idx % TAMANHO;
    return (xr === r && Math.abs(xc - c) === 1) || (xc === c && Math.abs(xr - r) === 1);
  }

  function moverManualJogador(idx) {
    if (animando) return;
    if (!podeMover(tabuleiroJogador, idx)) return;
    const novo = copiar(tabuleiroJogador);
    const vazio = novo.indexOf(0);
    novo[vazio] = novo[idx];
    novo[idx] = 0;
    setTabuleiroJogador(novo);
  }

  async function resolverAutomatico() {
    if (animando) return;
    // verificar solubilidade
    if (!ehSolucionavel(tabuleiroJogador, tabuleiroAlvo)) {
      setRelatorio(["Os estados possuem paridade diferente — não há solução possível para 8-puzzle entre eles."]);
      return;
    }

    setRelatorio(["Calculando solução..."]);
    setEstatisticas(null);

    const baseFn = heuristicaEscolhida === 'manhattan' ? heuristicaManhattan : heuristicaPecasFora;
    const hfn = criarHeuristica(Number(nivelHeuristica), baseFn, tabuleiroAlvo);
    let res;
    if (algoritmo === 'astar') res = resolverAEstrela(tabuleiroJogador, tabuleiroAlvo, hfn);
    else res = resolverGulosa(tabuleiroJogador, tabuleiroAlvo, hfn);

    if (!res.sucesso) {
      setRelatorio([`Solução não encontrada dentro do limite. Nós visitados: ${res.visitados}. Tempo: ${res.tempoMs.toFixed(2)} ms.`]);
      setEstatisticas({visitados: res.visitados, tempoMs: res.tempoMs, comprimento: null});
      return;
    }

    // res.estados e res.acoes (ex.: "peça 8 movida para esquerda")
    const passosAcoes = res.acoes; // tamanho = estados.length - 1
    const passosEstados = res.estados;

    // preparar relatório por extenso (frases completas)
    const rel = passosAcoes.map((a, i) => `Passo ${i+1}: ${a}.`);
    setRelatorio([`Solução encontrada! Tamanho do caminho: ${passosAcoes.length}.`, ...rel]);
    setEstatisticas({visitados: res.visitados, tempoMs: res.tempoMs, comprimento: passosAcoes.length});

    // animar no tabuleiro do jogador
    setAnimando(true);
    if (animRef.current) clearInterval(animRef.current);

    // animação sequencial (usar await + sleep)
    for (let i = 1; i < passosEstados.length; i++) {
      await new Promise(r => setTimeout(r, 600));
      setTabuleiroJogador(copyStateForSet(passosEstados[i]));
    }

    setAnimando(false);
  }

  // helper para garantir nova referência (evita problemas de comparação referencial)
  function copyStateForSet(s) { return s.slice(); }

  // Estilização inline (para facilitar uso direto)
  const styles = {
    app: { fontFamily: 'Arial, sans-serif', padding: 16 },
    container: { display: 'flex', gap: 40, justifyContent: 'center', marginTop: 16 },
    painel: { display: 'flex', flexDirection: 'column', alignItems: 'center' },
    tabuleiro: { display: 'grid', gridTemplateColumns: `repeat(${TAMANHO}, 70px)`, gap: 8, margin: '10px 0' },
    peca: { width: 70, height: 70, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, borderRadius: 6, border: '1px solid #666', background: '#eee', cursor: 'pointer' },
    vazio: { background: '#fff', border: '1px dashed #bbb', cursor: 'default' },
    botoes: { display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' },
    painelDireita: { minWidth: 420 }
  };

  return (
    <div style={styles.app}>
      <h2>Slide Puzzle — alvo embaralhado (imutável) & tabuleiro do jogador</h2>

      <div style={{display:'flex', gap:16, alignItems:'center', justifyContent:'center'}}>
        <div>
          <label>Algoritmo: </label>
          <select value={algoritmo} onChange={e => setAlgoritmo(e.target.value)}>
            <option value="astar">A* (ótimo se heurística admissível)</option>
            <option value="gulosa">Gulosa (apenas heurística)</option>
          </select>
        </div>
        <div>
          <label>Heurística: </label>
          <select value={heuristicaEscolhida} onChange={e => setHeuristicaEscolhida(e.target.value)}>
            <option value="manhattan">Soma das distâncias Manhattan</option>
            <option value="pecas">Quantidade de peças fora do lugar</option>
          </select>
        </div>
        <div>
          <label>Nível heurística: </label>
          <select value={nivelHeuristica} onChange={e => setNivelHeuristica(e.target.value)}>
            <option value={1}>1 (padrão)</option>
            <option value={2}>2 (lookahead 1 passo)</option>
          </select>
        </div>
      </div>

      <div style={styles.container}>
        <div style={styles.painel}>
          <h3>Tabuleiro Alvo (embaralhado) — Não editar</h3>
          <div style={styles.tabuleiro}>
            {tabuleiroAlvo.map((v,i) => (
              <div key={i} style={{...styles.peca, ...(v===0?styles.vazio:{} ), cursor: 'default'}}>{v===0? '': v}</div>
            ))}
          </div>
          <div style={styles.botoes}>
            <button onClick={embaralharAlvo} disabled={animando}>🔀 Embaralhar alvo</button>
            <button onClick={() => { setTabuleiroJogador(objetivoPadrao()); setRelatorio([]); setEstatisticas(null); }} disabled={animando}>♻️ Reset jogador</button>
          </div>
        </div>

        <div style={{...styles.painel, ...styles.painelDireita}}>
          <h3>Tabuleiro do Jogador — movimente manualmente ou use resolver</h3>
          <div style={styles.tabuleiro}>
            {tabuleiroJogador.map((v,i) => (
              <button
                key={i}
                onClick={() => moverManualJogador(i)}
                style={{...styles.peca, ...(v===0?styles.vazio:{}), opacity: animando?0.85:1}}
              >{v===0? '': v}</button>
            ))}
          </div>

          <div style={styles.botoes}>
            <button onClick={resolverAutomatico} disabled={animando}>🤖 Resolver automático</button>
            <button onClick={() => { setTabuleiroJogador(objetivoPadrao()); setRelatorio([]); setEstatisticas(null); }} disabled={animando}>↺ Reiniciar jogador</button>
          </div>

          <div style={{marginTop:12, textAlign:'left'}}>
            <h4>Relatório por extenso (passo a passo)</h4>
            {relatorio.length === 0 ? (<div>Nenhuma execução ainda.</div>) : (
              <ol>
                {relatorio.map((r, idx) => <li key={idx} style={{marginBottom:6}}>{r}</li>)}
              </ol>
            )}

            <h4>Estatísticas</h4>
            {estatisticas ? (
              <div>
                <div>Nós visitados: {estatisticas.visitados}</div>
                <div>Tempo: {estatisticas.tempoMs.toFixed(2)} ms</div>
                <div>Tamanho do caminho: {estatisticas.comprimento}</div>
              </div>
            ) : (<div>—</div>)}
          </div>

        </div>
      </div>

      <div style={{marginTop:18, fontSize:12, color:'#555'}}>
        Dica: clique nas peças do tabuleiro do jogador para movê-las (apenas movimentos adjacentes ao espaço vazio). Use "Embaralhar alvo" para gerar um objetivo novo (imutável) e tente chegar até ele movendo o seu tabuleiro manualmente — ou clique em "Resolver automático" para ver a solução animada com relatório por extenso.
      </div>
    </div>
  );
}
