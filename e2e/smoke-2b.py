# Teste ponta a ponta do bloco 2B (Estoque, Previsão, Vendas). Requer API em :3001, web em :5173 e playwright.
from playwright.sync_api import sync_playwright
errors=[]
def login(pg):
    pg.goto('http://localhost:5173/login'); pg.fill('#email','jose@mercadinhosaojose.com.br'); pg.fill('#pw','nexora123'); pg.click('button:has-text("Entrar na Plataforma")'); pg.wait_for_selector('text=Situação do Estoque')
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1360,'height':900},color_scheme='dark',locale='pt-BR'); pg=ctx.new_page()
    pg.on('console',lambda m: errors.append((m.type,m.text[:200])) if m.type=='error' else None); pg.on('pageerror',lambda e: errors.append(('pageerror',str(e)[:200])))
    login(pg)
    # ---------- ESTOQUE
    pg.click('nav >> text=Estoque'); pg.wait_for_selector('text=Mostrando'); pg.wait_for_timeout(400)
    print('ESTOQUE kpis:', [t.replace('\n',' ') for t in pg.locator('.kpi-value').all_inner_texts()])
    print(' linhas pág1:', pg.locator('tbody tr').count(), '|', pg.inner_text('.card-foot >> nth=-1')[:60].replace('\n',' '))
    pg.screenshot(path='./e2e-shots/estoque-dark.png', full_page=True)
    pg.select_option('select[aria-label=Status]','critico'); pg.wait_for_timeout(700); print(' filtro crítico ->', pg.locator('tbody tr').count(),'linhas')
    pg.fill('input[aria-label="Buscar produtos"]','leite'); pg.wait_for_timeout(800); print(' busca "leite" ->', pg.locator('tbody tr').count(),'linha(s):', pg.locator('tbody tr .prod b').all_inner_texts())
    pg.click('button:has-text("Repor Pedido")'); pg.wait_for_selector('.toast'); print(' repor:', pg.inner_text('.toast'))
    pg.wait_for_selector('text=Pedidos de reposição a caminho'); pg.click('button:has-text("Marcar recebido")'); pg.wait_for_selector('text=Pedido recebido'); print(' recebimento ok')
    pg.wait_for_timeout(600)
    pg.click('button:has-text("Contar") >> nth=0'); pg.fill('#cnt','77'); pg.click('button:has-text("Salvar contagem")'); pg.wait_for_selector('text=Contagem registrada'); print(' contagem ok')
    pg.click('button:has-text("Limpar")'); pg.wait_for_timeout(600)
    pg.click('button:has-text("Novo Produto")'); pg.fill('#f-sku','9999'); pg.fill('#f-name','Biscoito Teste'); pg.fill('#f-brand','Marca X'); pg.fill('#f-cat','Mercearia'); pg.fill('#f-price','5.5'); pg.click('button:has-text("Cadastrar produto")'); pg.wait_for_selector('text=Produto cadastrado'); print(' novo produto ok')
    pg.click('button:has-text("Novo Pedido")'); pg.wait_for_selector('text=Novo pedido de reposição'); pg.select_option('#pp',index=1); print(' novo pedido modal: qty sugerida =', pg.input_value('#pq')); pg.keyboard.press('Escape')
    pg.click('button:has-text("2") >> nth=0') if pg.locator('.pager button:has-text("2")').count() else None
    # ---------- PREVISÃO
    pg.click('nav >> text=Previsão de demanda'); pg.wait_for_selector('text=Projeção Comparativa'); pg.wait_for_timeout(500)
    print('PREVISÃO kpis:', [t.replace('\n',' ') for t in pg.locator('.kpi-value').all_inner_texts()], '| tabela', pg.locator('tbody tr').count(),'linhas')
    print(' pico:', pg.locator('.badge-accent').first.inner_text())
    pg.screenshot(path='./e2e-shots/previsao-dark.png', full_page=True)
    pg.click('button:has-text("30 dias")'); pg.wait_for_timeout(700); pg.select_option('select[aria-label=Categoria]','Bebidas'); pg.wait_for_timeout(800)
    print(' filtro Bebidas/30d ->', pg.locator('tbody tr .prod b').all_inner_texts(), '| trigger oculto:', pg.locator('text=Gatilho de Demanda').count()==0)
    pg.select_option('select[aria-label=Categoria]',''); pg.wait_for_timeout(600); pg.click('text=Ver catálogo completo'); pg.wait_for_timeout(700); print(' catálogo completo:', pg.locator('tbody tr').count(),'linhas')
    # ---------- VENDAS
    pg.click('nav >> text=Vendas'); pg.wait_for_selector('text=Produtos Mais Vendidos'); pg.wait_for_timeout(600)
    print('VENDAS kpis:', [t.replace('\n',' ') for t in pg.locator('.kpi-value').all_inner_texts()])
    pg.screenshot(path='./e2e-shots/vendas-dark.png', full_page=True)
    pg.click('button:has-text("7 dias")'); pg.wait_for_timeout(700); print(' 7 dias ->', pg.locator('.kpi-value').first.inner_text())
    pg.click('button:has-text("Por Quantidade")'); pg.wait_for_timeout(600)
    pg.click('button:has-text("1 ano")'); pg.wait_for_timeout(900); print(' 1 ano ->', pg.locator('.kpi-value').first.inner_text())
    pg.click('button:has-text("Promover") >> nth=0'); pg.wait_for_selector('text=Desconto sugerido'); print(' modal promoção:', pg.inner_text('.modal-body .kv').replace('\n',' | ')[:160]); pg.keyboard.press('Escape')
    ctx.close()
    ctx=b.new_context(viewport={'width':1360,'height':900},color_scheme='light',locale='pt-BR'); pg=ctx.new_page(); pg.on('pageerror',lambda e: errors.append(('pageerror',str(e)[:200])))
    login(pg); pg.goto('http://localhost:5173/previsao'); pg.wait_for_selector('text=Projeção Comparativa'); pg.wait_for_timeout(600); pg.screenshot(path='./e2e-shots/previsao-light.png', full_page=True)
    b.close()
print('ERROS DE CONSOLE:', errors or 'nenhum')
