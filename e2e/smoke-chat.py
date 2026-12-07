# Teste ponta a ponta do Chat de IA. Requer API em :3001, web em :5173 e playwright.
from playwright.sync_api import sync_playwright
errors=[]
def login(pg):
    pg.goto('http://localhost:5173/login'); pg.fill('#email','jose@mercadinhosaojose.com.br'); pg.fill('#pw','nexora123'); pg.click('button:has-text("Entrar na Plataforma")'); pg.wait_for_selector('text=Situação do Estoque')
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1440,'height':900},color_scheme='dark',locale='pt-BR'); pg=ctx.new_page()
    pg.on('console',lambda m: errors.append((m.type,m.text[:200])) if m.type=='error' else None); pg.on('pageerror',lambda e: errors.append(('pageerror',str(e)[:200])))
    login(pg)
    pg.click('nav >> text=Nexora IA'); pg.wait_for_selector('text=Como posso ajudar'); pg.wait_for_timeout(500)
    print('estado vazio ok | chips:', pg.locator('.sugg .chip').count(), '| fontes no painel:', pg.locator('.src').count())
    pg.screenshot(path='./e2e-shots/chat-empty.png')
    pg.click('.sugg .chip >> nth=0'); pg.wait_for_selector('.bubble.ai p'); pg.wait_for_timeout(500)
    print('resposta:', pg.inner_text('.bubble.ai p')[:140].replace('\n',' '))
    print('cards:', pg.locator('.pcard').count(), '| ações pendentes:', pg.locator('.chat-right .opt').count(), '| meta:', pg.inner_text('.msg-meta >> nth=-1')[:90])
    print('fontes:', pg.locator('.srcs .chip').all_inner_texts())
    print('título na lista:', pg.locator('.conv.on .conv-main span').inner_text()[:50])
    print('produto em foco:', pg.locator('.chat-right .card:nth-child(2) b').first.inner_text())
    pg.screenshot(path='./e2e-shots/chat-dark.png', full_page=False)
    pg.click('.pcard >> nth=1'); pg.wait_for_timeout(700); print('foco após clicar no 2º card:', pg.locator('.chat-right .card:nth-child(2) b').first.inner_text())
    pg.locator('.chat-right .opt input').first.check(); print('botão:', pg.inner_text('button:has-text("Executar")'))
    pg.click('button:has-text("Executar selecionadas")'); pg.wait_for_selector('.toast'); print('toast:', pg.inner_text('.toast >> nth=-1')); pg.wait_for_timeout(800)
    print('pendentes agora:', pg.inner_text('.chat-right .badge-primary'), '| executadas:', pg.locator('.chat-right .opt.done').count())
    pg.click('button:has-text("Executar todas")'); pg.wait_for_timeout(900); print('após executar todas:', pg.inner_text('.chat-right .badge-primary'))
    # pergunta digitada + Enter
    pg.fill('textarea','Como está o feijão?'); pg.keyboard.press('Enter'); pg.wait_for_selector('.bubble.ai >> nth=1'); pg.wait_for_timeout(500); print('Enter envia:', pg.locator('.bubble.ai').count(),'respostas')
    # configurações
    pg.click('button:has-text("Configurar IA")'); pg.wait_for_selector('text=Tom de resposta'); pg.screenshot(path='./e2e-shots/chat-config.png')
    pg.click('text=Analítico & detalhado'); pg.uncheck('text=Identificar fontes de dados >> xpath=ancestor::label//input'); pg.click('button:has-text("Salvar configurações")'); pg.wait_for_selector('text=Configurações salvas'); pg.wait_for_timeout(600)
    pg.fill('textarea','O que devo comprar esta semana?'); pg.keyboard.press('Enter'); pg.wait_for_selector('.bubble.ai >> nth=2'); pg.wait_for_timeout(500)
    last=pg.locator('.bubble.ai p').last.inner_text(); print('tom analítico aplicado:', 'Cada pedido' in last, '| sem chips de fonte na última:', pg.locator('.msg >> nth=-1 >> .srcs .chip').count()==0)
    # nova conversa + fixar + buscar + excluir
    pg.click('button:has-text("Nova conversa")'); print('nova conversa limpa:', pg.locator('.bubble').count()==0)
    pg.click('.conv >> nth=0 >> [aria-label^="Opções"]'); pg.click('text=Fixar'); pg.wait_for_timeout(500); print('grupos:', pg.locator('.conv-group').all_inner_texts())
    pg.fill('input[aria-label="Buscar no histórico"]','comprar'); pg.wait_for_timeout(700); print('busca:', pg.locator('.conv').count(),'resultado(s)')
    pg.fill('input[aria-label="Buscar no histórico"]','zzzz'); pg.wait_for_timeout(700); print('busca vazia:', pg.locator('text=Nada encontrado').count()==1)
    pg.fill('input[aria-label="Buscar no histórico"]','')
    # desativar copilot
    pg.click('button:has-text("Configurar IA")'); pg.wait_for_selector('text=Copilot operacional'); pg.uncheck('[role=switch]'); pg.click('button:has-text("Salvar configurações")'); pg.wait_for_timeout(900)
    print('copilot off: textarea desabilitada =', pg.locator('textarea').is_disabled(), '| aviso:', pg.locator('text=O Copilot está desativado').count()>0)
    pg.click('button:has-text("Configurar IA")'); pg.click('button:has-text("Restaurar padrão")'); pg.wait_for_timeout(700); pg.click('button:has-text("Cancelar")'); pg.wait_for_timeout(500); print('restaurado: textarea habilitada =', pg.locator('textarea').is_enabled())
    pg.click('button:has-text("Configurar IA")'); pg.click('button:has-text("Limpar todo o histórico")'); pg.click('button:has-text("Apagar tudo")'); pg.wait_for_selector('text=conversa(s) apagada'); pg.wait_for_timeout(700); print('histórico limpo:', pg.locator('.conv').count()==0)
    ctx.close()
    ctx=b.new_context(viewport={'width':1440,'height':900},color_scheme='light',locale='pt-BR'); pg=ctx.new_page(); pg.on('pageerror',lambda e: errors.append(('pageerror',str(e)[:200])))
    login(pg); pg.goto('http://localhost:5173/chat'); pg.wait_for_selector('text=Como posso ajudar'); pg.click('.sugg .chip >> nth=1'); pg.wait_for_selector('.bubble.ai p'); pg.wait_for_timeout(600); pg.screenshot(path='./e2e-shots/chat-light.png')
    b.close()
print('ERROS DE CONSOLE:', errors or 'nenhum')
