# Nexora — Guia do Chat de IA

## 1. O que o chat faz
Responde perguntas sobre compras, estoque, vendas e previsão **com os números reais do negócio**, cita os produtos envolvidos em cartões, sugere ações de reposição e só executa quando você confirma.

## 2. Arquitetura (explique assim na banca)
```
Pergunta → ChatService.buildSnapshot  (retrato do negócio: motor de previsão + vendas + estoque + calendário)
        ├─ com ANTHROPIC_API_KEY → askLlm (IA generativa só redige; devolve JSON)
        └─ sem chave / falha     → localAnswer (motor local, 100% determinístico)
        → finalize (VALIDA: produtos reais, ações com necessidade, quantidade ≤ 150% da sugestão)
        → salva mensagem + ações pendentes → tela
```
**Princípio de segurança:** a IA nunca calcula nem executa nada. Ela recebe números prontos, e tudo que devolve passa por `finalize`. Pedidos só nascem quando o usuário marca e clica em "Executar".

## 3. Mapa dos arquivos (backend `apps/api/src`)
| Arquivo | Papel |
|---|---|
| `chat/chat.service.ts` | conversas, histórico, retenção, envio, execução de ações, painéis laterais, limite de 20 msg/min |
| `chat/local-answer.ts` | detecta a intenção (comprar, estoque, parados, vendas, previsão, produto, resumo) e monta a resposta com números reais; respeita tom direto/analítico |
| `chat/llm.ts` | prompt do sistema, "retrato" compacto (produtos viram p1, p2…), chamada à API, `parseModelReply` |
| `chat/finalize.ts` | **a barreira de segurança** entre a IA e o usuário |
| `ai/ai-settings.service.ts` | preferências (perfil, tom, transparência, retenção) |
| `common/calendar.ts` | dia útil do mês, 5º dia útil |
Frontend: `pages/Chat.tsx` (3 colunas) e `components/AiSettingsModal.tsx` (abas Geral, Dados, Chat).

## 4. Como as configurações do Figma afetam o sistema (todas funcionam)
- **Perfil de decisão** (Conservador/Equilibrado/Econômico): muda a cobertura-alvo do pedido sugerido (21/14/7 dias) em **todo o sistema**, não só no chat.
- **Tom** (Direto/Analítico): muda o texto (curto × com cálculos). Tanto no motor local quanto no prompt da IA.
- **Mostrar confiança / fontes / ações rápidas**: escondem esses elementos nas respostas.
- **Retenção**: conversas sem atividade além do prazo são apagadas. **Limpar histórico** apaga tudo.
- **Copilot desligado**: o servidor recusa novas perguntas (403) e a tela desabilita o campo.

## 5. Testes
`npm run api:test` (38 testes, incluindo: intenção, números das respostas, `finalize` contra produtos falsos e quantidades infladas, parse da saída da IA, prompt injection não entra no system) · `e2e/smoke-chat.py` (navegador real).

## 6. Limitações (diga com franqueza)
- **A integração com a IA generativa não foi testada com chave real** (só com simulação). Sem chave, o chat usa o motor local — que funciona de verdade.
- O motor local entende 7 tipos de pergunta por palavras-chave, incluindo consulta geral de estoque; a IA generativa cobre perguntas livres.
- Do Figma, ficaram de fora: previsão do tempo (não há fonte de dados), microfone e anexos, integrações PDV/ERP reais e as abas Recomendações/Alertas do "Configurar IA".
- "Fornecedor homologado" do Figma virou "Prazo do fornecedor" (não há cadastro de fornecedores).
- Sugestão de combos exige dados de cesta por cupom, que o banco ainda não tem.
