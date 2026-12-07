# Teste ponta a ponta (requer: pip install playwright && playwright install chromium, API em :3001 e web em :5173)
# Fluxo: login → dashboard (escuro/claro) → Repor → período → cadastro → onboarding → sessão → rota protegida
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for scheme in ['dark','light']:
        ctx=b.new_context(viewport={'width':1360,'height':900},color_scheme=scheme,locale='pt-BR')
        pg=ctx.new_page()
        pg.on('console',lambda m: errors.append((scheme,m.type,m.text[:160])) if m.type in('error','warning') else None)
        pg.on('pageerror',lambda e: errors.append((scheme,'pageerror',str(e)[:160])))
        pg.goto('http://localhost:5173/login'); pg.wait_for_selector('text=Acesse sua conta')
        pg.screenshot(path=f'./e2e-shots/login-{scheme}.png')
        pg.fill('#email','jose@mercadinhosaojose.com.br'); pg.fill('#pw','nexora123'); pg.click('button:has-text("Entrar na Plataforma")')
        pg.wait_for_selector('text=Evolução e Previsão de Vendas'); pg.wait_for_timeout(600)
        pg.screenshot(path=f'./e2e-shots/dash-{scheme}.png',full_page=True)
        if scheme=='dark':
            print('h1:',pg.inner_text('header h1'))
            pg.click('button:has-text("Repor") >> nth=0'); pg.wait_for_selector('.toast'); print('toast:',pg.inner_text('.toast'))
            pg.click('button:has-text("7 dias") >> nth=0'); pg.wait_for_timeout(800); print('KPI vendas 7d:',pg.inner_text('.kpi-value >> nth=0'))
        ctx.close()
    # fluxo de cadastro + onboarding
    ctx=b.new_context(viewport={'width':1360,'height':900},color_scheme='dark'); pg=ctx.new_page()
    pg.on('pageerror',lambda e: errors.append(('reg','pageerror',str(e)[:160])))
    pg.goto('http://localhost:5173/cadastro'); pg.fill('#n','Maria Souza'); pg.fill('#e','maria@loja.com'); pg.fill('#b','Loja da Maria'); pg.fill('#p','senhaforte9'); pg.check('input[type=checkbox]')
    pg.click('button:has-text("Criar Minha Conta")'); pg.wait_for_selector('text=Bem-vindo à Nexora'); pg.screenshot(path='./e2e-shots/onboarding-dark.png')
    pg.click('button:has-text("Concluir e Acessar")'); pg.wait_for_selector('text=Evolução e Previsão de Vendas',timeout=15000); print('maria dashboard ok:',pg.inner_text('header h1'))
    pg.reload(); pg.wait_for_selector('text=Situação do Estoque'); print('sessão persiste após reload: ok')
    # senha errada
    ctx2=b.new_context(); p2=ctx2.new_page(); p2.goto('http://localhost:5173/login'); p2.fill('#email','x@y.com'); p2.fill('#pw','errada'); p2.click('button:has-text("Entrar")'); p2.wait_for_selector('.form-error'); print('erro login:',p2.inner_text('.form-error'))
    p2.goto('http://localhost:5173/estoque'); p2.wait_for_url('**/login'); print('rota protegida redireciona: ok')
    b.close()
print('ERROS DE CONSOLE:',errors or 'nenhum')
