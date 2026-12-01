

// ---------- operações do painel ----------

function cancelarAgendamentos(programacaoId, novaSituacao) {
  var alterados = 0;
  linhas(ABA.AGENDAMENTOS).forEach(function (a) {
    if (String(a.ProgramacaoId) !== String(programacaoId)) return;
    if (a.Situacao !== SIT_POST.AGENDADO && a.Situacao !== SIT_POST.PAUSADO) return;
    gravarCampo(ABA.AGENDAMENTOS, a._linha, 'Situacao', novaSituacao);
    alterados++;
  });
  return alterados;
}

function cancelarProgramacao(programacaoId) {
  var n = cancelarAgendamentos(programacaoId, SIT_POST.CANCELADO);
  mudarSituacao(programacaoId, SIT.CANCELADA);
  registrar('INFO', programacaoId, 'CANCELADA', n + ' publicações canceladas.');
  notificar('Programação cancelada: ' + programacaoId,
    'A programação ' + programacaoId + ' foi cancelada e ' + n +
    ' publicações que estavam na fila foram retiradas.', programacaoId);
  return n;
}

function acharProgramacao(id) {
  return linhas(ABA.PROGRAMACOES).filter(function (p) {
    return String(p.ID) === String(id);
  })[0] || null;
}

function mudarSituacao(programacaoId, situacao, erro) {
  var prog = acharProgramacao(programacaoId);
  if (!prog) return false;
  var campos = { Situacao: situacao };
  if (erro !== undefined) campos.Erro = String(erro).slice(0, 900);
  gravarCampos(ABA.PROGRAMACOES, prog._linha, campos);
  return true;
}

function reprovarProgramacao(programacaoId, motivo) {
  cancelarAgendamentos(programacaoId, SIT_POST.CANCELADO);
  mudarSituacao(programacaoId, SIT.REPROVADA, motivo || '');
  registrar('INFO', programacaoId, 'REPROVADA', motivo || '');
  return true;
}
