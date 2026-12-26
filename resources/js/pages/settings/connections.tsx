import { Head } from '@inertiajs/react';
import { SecretDialog, useFlashSecret } from '@/components/secret';
import { AiAccess } from '@/components/settings/ai-access';
import type { McpSettings } from '@/components/settings/ai-access';
import { Tokens } from '@/components/settings/tokens';
import type { Token } from '@/components/settings/tokens';
import { t } from '@/lib/i18n';

/** What other systems may do here: each person's own tokens, and the key of an AI gateway. */
export default function Connections({
    tokens,
    rate_limit,
    mcp,
}: {
    tokens: Token[];
    rate_limit: number;
    /** Owners and admins only. */
    mcp: McpSettings | null;
}) {
    const [secret, clearSecret] = useFlashSecret();

    return (
        <>
            <Head title={t('Connections')} />
            {mcp && <AiAccess mcp={mcp} />}
            <Tokens tokens={tokens} rate_limit={rate_limit} />
            <SecretDialog secret={secret} onClose={clearSecret} />
        </>
    );
}
