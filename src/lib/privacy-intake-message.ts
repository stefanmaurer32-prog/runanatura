export const intakeReferenceToken = '[Vorgangsnummer]';

export function privacyIntakeMessage(subject: string, body: string, reference: string | number) {
  const number = String(reference);
  const hasReference = subject.includes(intakeReferenceToken) || body.includes(intakeReferenceToken);
  return {
    subject: subject.replaceAll(intakeReferenceToken, number),
    body: [
      body.replaceAll(intakeReferenceToken, number),
      hasReference ? '' : `Vorgang ${number}`,
    ].filter(Boolean).join('\n\n'),
  };
}
