param([switch]$Remote)

$ErrorActionPreference = 'Stop'
$email = Read-Host 'E-mail do responsável'
$previousEncoding = $OutputEncoding
if ($Remote) {
    try {
        $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
        @{ email = $email } | ConvertTo-Json -Compress | node scripts/provision-worker.js --remote
        if ($LASTEXITCODE -ne 0) { throw 'O provisionamento falhou.' }
    } finally {
        $OutputEncoding = $previousEncoding
    }
    exit
}
$password = Read-Host 'Senha (15 a 128 caracteres)' -AsSecureString
$confirmation = Read-Host 'Repita a senha' -AsSecureString
$secret = [System.Net.NetworkCredential]::new('', $password).Password
try {
    if ($secret -cne [System.Net.NetworkCredential]::new('', $confirmation).Password) {
        throw 'As duas senhas precisam ser iguais.'
    }
    $previousEncoding = $OutputEncoding
    $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    try {
        $argsForNode = @('scripts/provision-worker.js')
        if ($Remote) { $argsForNode += '--remote' }
        @{ email = $email; password = $secret } | ConvertTo-Json -Compress | node @argsForNode
        if ($LASTEXITCODE -ne 0) { throw 'O provisionamento falhou.' }
    } finally {
        $OutputEncoding = $previousEncoding
    }
} finally {
    Remove-Variable secret, password, confirmation
}
