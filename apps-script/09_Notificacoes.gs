/**
 * Avisos por e-mail. Usa o e-mail da própria conta Google — não custa nada e não
 * depende de nenhum serviço externo.
 * Cota gratuita: 100 e-mails por dia, muito acima do que este sistema usa.
 */

function destinatario() {
  return cfg('EMAIL_NOTIFICACAO') || Session.getEffectiveUser().getEmail();
}

/**
 * Manda o aviso. A mesma mensagem não sai duas vezes no mesmo dia — é o que impede
 * notificação repetida quando uma rotina roda várias vezes.
 */
function notificar(assunto, corpo, programacaoId) {
  // A impressão digital inclui o corpo: dois problemas diferentes com o mesmo título
  // são dois avisos, e não um só.
  var chave = 'notif_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.MD5,
      assunto + '|' + (programacaoId || '') + '|' + corpo + '|' +
      fmt(new Date(), 'yyyy-MM-dd'))).slice(0, 200);
  var cache = CacheService.getScriptCache();
  if (cache.get(chave)) {
    registrar('INFO', programacaoId, 'NOTIFICACAO_REPETIDA', assunto);
    return false;
  }
  cache.put(chave, '1', 21600);

  try {
    MailApp.sendEmail({
      to: destinatario(),
      subject: '[Woodstock] ' + assunto,
      body: limparSegredos(corpo) + '\n\n--\nAutomação Woodstock'
    });
    registrar('INFO', programacaoId, 'NOTIFICADO', assunto);
    return true;
  } catch (e) {
    registrar('ERRO', programacaoId, 'NOTIFICACAO_FALHOU', e.message);
    return false;
  }
}

function avisarFalhaInterna(assunto, detalhe) {
  notificar(assunto, 'Deu problema numa parte automática do sistema.\n\n' + detalhe +
    '\n\nNada foi publicado por causa disso.', '');
}

