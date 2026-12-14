import { Notice } from '@/components/ui';

export function TeamOnly() {
  return (
    <Notice>
      Só para a equipe. As anamneses aparecem para as contas cadastradas como destinatárias no painel administrativo,
      com o e-mail confirmado.
    </Notice>
  );
}
