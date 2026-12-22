# Diagnóstico ZBarberPlus
- [x] Consultar status e diagnósticos da compilação hospedada: último run concluído, sem erros, mas sem commit servido e fora de sincronia.
- [x] Confirmar webhook público sem credenciais: JSON vazio retorna 403 «Credencial ausente.».
- [x] Diferenciar rejeições de cabeçalhos e testar as quatro respostas 403 na função reimplantada, sem dados reais; 19 testes passaram.
- [x] Verificar /simular no navegador do sandbox: tela disponível sem erros; navegador externo redireciona ao login Lovable.
- [ ] Restabelecer a implantação hospedada: depende de renovar a prévia pelo editor Lovable e verificar seu vínculo com o commit. A interface externa exige login e não há ação de implantação de prévia disponível neste ambiente.

Evidência da plataforma: run `br_f71fea53-1478-58dc-982b-173941da52c4`, commit `1d03a61`, concluído às 00:21:51 UTC de 22/12/2026; diagnósticos e alvos falhos vazios, `in_sync=false`, sem commit servido informado. Não foi confirmado um erro atual de compilação nem corrigida a hospedagem. Nenhuma configuração de compilação foi alterada sem um erro que justificasse isso.

Restrições: preservar UI e Worker local; não publicar produção, ler segredos, alterar banco/dados ou habilitar cobranças.
