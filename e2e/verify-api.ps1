# Read only the expected settings from the JVM actually listening on the API port.
$ErrorActionPreference = 'Stop'
$owners = @(Get-NetTCPConnection -State Listen -LocalPort 8080 |
    Select-Object -ExpandProperty OwningProcess -Unique)
if ($owners.Count -ne 1) { throw 'Expected one API listener' }
$api = Get-CimInstance Win32_Process -Filter "ProcessId=$($owners[0])"
if ($api.CommandLine -notmatch 'com\.kdilts\.api\.PortfolioApiApplication\s*$') {
    throw 'Unexpected API process'
}

# Do not join another recording, export a recording or log the environment.
$id = $owners[0]
$check = jcmd $id JFR.check
if ($LASTEXITCODE -ne 0 -or !($check -match 'No available recordings')) {
    throw 'Cannot verify API safely. Check JDK access and active flight recordings.'
}
$name = "portfolio-e2e-$([guid]::NewGuid())"
$started = jcmd $id JFR.start "name=$name" settings=none dumponexit=false maxage=1m '+jdk.InitialEnvironmentVariable#enabled=true' '+jdk.InitialEnvironmentVariable#period=beginChunk'
if ($LASTEXITCODE -ne 0 -or !($started -match 'Started recording')) { throw 'JFR start failed' }
try {
    # JFR publishes the initial events asynchronously.
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    do {
        $settings = jcmd $id JFR.view width=250 environment-variables |
            Select-String '^\s*(FIRESTORE_EMULATOR_HOST|FIREBASE_AUTH_EMULATOR_HOST|GOOGLE_CLOUD_PROJECT|FIREBASE_PROJECT_ID|SPRING_PROFILES_ACTIVE)\s+'
    } until ($settings -or [DateTime]::UtcNow -ge $deadline)
    $expected = @{
        FIRESTORE_EMULATOR_HOST = '127.0.0.1:8081'
        FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
        GOOGLE_CLOUD_PROJECT = 'kd-portfolio-prod'
        SPRING_PROFILES_ACTIVE = 'local'
    }
    if ($settings -match '^\s*FIREBASE_PROJECT_ID\s+') { $expected.FIREBASE_PROJECT_ID = 'kd-portfolio-prod' }
    foreach ($key in $expected.Keys) {
        $value = [regex]::Escape($expected[$key])
        if (!($settings -cmatch "^\s*$key\s+$value\s*$")) { throw "Unverified API setting $key" }
    }
    Write-Output $id
} finally {
    jcmd $id JFR.stop "name=$name" | Out-Null
}
