# Security Notes

Este projeto depende de arquivos sensíveis locais para funcionar em alguns cenários.

## Nunca publique

- `cookies/*.txt`
- `session/*`
- `history/*.json`
- `logs/*.log`
- `.env`
- `.env.local`
- `.hf-cache/`
- `.venv-transcribe/`
- qualquer arquivo exportado do navegador com cookies
- qualquer backup de sessão do WhatsApp

## Riscos operacionais

- cookies podem dar acesso reutilizável à sessão da plataforma
- a sessão do WhatsApp em `session/` é sensível
- `Baileys` é cliente não oficial
- `yt-dlp` pode quebrar quando as plataformas mudarem
- conteúdos privados, login obrigatório e rate limit podem impedir downloads
- `ALLOWED_SENDERS` vazio deixa o bot aberto para qualquer número
- o bot pode sincronizar histórico e guardar contexto local em `history/` por até 8 dias
- fallback autenticado de Instagram pode usar a conta logada como ponte para buscar mídia
- se o Jarvis estiver habilitado, contexto textual e transcrições podem sair do servidor

## Recomendações

- use um número secundário
- use contas secundárias nas plataformas, se fizer sentido
- mantenha permissões restritas em `cookies/`, `session/`, `logs/` e `history/`
- revise o repositório com busca por segredos antes de qualquer publicação
- não use este repositório público como lugar para guardar estado de produção
- preencha `ALLOWED_SENDERS` se não quiser bot aberto
- deixe `ENABLE_JARVIS=false` e `JARVIS_ENABLED=false` se não quiser tráfego externo de contexto
