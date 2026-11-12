param([string]$OutputDirectory = (Join-Path $env:TEMP 'nexedu-transcription-fixtures'))
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$OutputDirectory = (Resolve-Path -LiteralPath $OutputDirectory).Path
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$english = 'React hooks manage component state. PostgreSQL stores relational data. OAuth protects access to private video. This is the final sentence.'
$tail = 'Final checkpoint verifies the last part of this technology lesson.'
foreach ($entry in @(@('english', $english), @('tail', $tail))) {
  $synth.SetOutputToWaveFile((Join-Path $OutputDirectory ($entry[0] + '.wav')))
  $synth.Speak($entry[1])
  $synth.SetOutputToNull()
}
$synth.Dispose()
# Public synthetic samples, restricted to noncommercial technical evaluation.
# Source/attribution: https://github.com/NTT123/Vietnamese-Text-To-Speech-Dataset
# No source audio or private Creator video is committed by this preparation script.
$source = 'https://raw.githubusercontent.com/NTT123/Vietnamese-Text-To-Speech-Dataset/master/'
foreach ($name in @('000000.wav','022878.wav')) {
  $target = Join-Path $OutputDirectory $name
  if (!(Test-Path -LiteralPath $target)) { Invoke-WebRequest -Uri ($source + $name) -OutFile $target -UseBasicParsing }
}
function Convert-Audio([string]$name) {
  & ffmpeg -nostdin -loglevel error -y -i (Join-Path $OutputDirectory ($name + '.wav')) -ac 1 -ar 16000 (Join-Path $OutputDirectory ($name + '.flac'))
  if ($LASTEXITCODE -ne 0) { throw 'Fixture audio conversion failed' }
}
foreach ($name in @('english','tail','000000','022878')) { Convert-Audio $name }
$enFile = Join-Path $OutputDirectory 'english.flac'
$viFile = Join-Path $OutputDirectory '000000.flac'
$tailFile = Join-Path $OutputDirectory 'tail.flac'
& ffmpeg -nostdin -loglevel error -y -i $viFile -f lavfi -t 2 -i 'anullsrc=r=16000:cl=mono' -i $enFile -filter_complex '[0:a][1:a][2:a]concat=n=3:v=0:a=1[out]' -map '[out]' (Join-Path $OutputDirectory 'mixed.flac')
& ffmpeg -nostdin -loglevel error -y -i $enFile -f lavfi -i 'anoisesrc=color=pink:amplitude=0.03:sample_rate=16000:seed=42' -filter_complex '[0:a][1:a]amix=inputs=2:duration=first:normalize=0[out]' -map '[out]' (Join-Path $OutputDirectory 'noise.flac')
& ffmpeg -nostdin -loglevel error -y -f lavfi -i 'anullsrc=r=16000:cl=mono' -t 8 (Join-Path $OutputDirectory 'silence.flac')
& ffmpeg -nostdin -loglevel error -y -i $enFile -i $tailFile -filter_complex '[1:a]adelay=1740000:all=1[tail];[0:a][tail]amix=inputs=2:duration=longest:normalize=0[out]' -map '[out]' (Join-Path $OutputDirectory 'long.flac')
if ($LASTEXITCODE -ne 0) { throw 'Fixture generation failed' }
$vi = '"Ai" đây tức là một kẻ ăn mày vậy. Anh ta chưa kịp quay đi thì đã thấy mấy con chó vàng chạy xồng xộc ra cứ nhảy xổ vào chân anh.'
$vi2 = 'Ừ, thế mày đã nuôi được bố mẹ mày bữa nào chưa, hay xưa nay vẫn báo hại cơm cha áo mẹ mãi? Mấy hôm thấy ông đơ mặt không thèm nói, mày lại làm già à?'
function Duration([string]$name) {
  $value = & ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 (Join-Path $OutputDirectory ($name + '.flac'))
  return [double]::Parse($value, [Globalization.CultureInfo]::InvariantCulture)
}
function Fixture($name,$group,$reference,$terms,$anchors,$tailTerms) {
  return @{ id=$name; group=$group; file=(Join-Path $OutputDirectory ($name+'.flac')); duration=(Duration $name); reference=$reference; terms=@($terms); anchors=@($anchors); tailTerms=@($tailTerms) }
}
$terms = @('React','PostgreSQL','OAuth')
$fixtures = @(
  (Fixture 'english' 'en' $english $terms @(@{word='React';start=0}) @('final sentence')),
  (Fixture '000000' 'vi' $vi @() @(@{word='Ai';start=0}) @('chân anh')),
  (Fixture '022878' 'vi' $vi2 @() @(@{word='Ừ';start=0}) @('làm già')),
  (Fixture 'mixed' 'mixed' ($vi+' '+$english) $terms @(@{word='React';start=((Duration '000000')+2)}) @('final sentence')),
  (Fixture 'noise' 'noise' $english $terms @(@{word='React';start=0}) @('final sentence')),
  (Fixture 'silence' 'silence' '' @() @() @()),
  (Fixture 'long' 'long' ($english+' '+$tail) $terms @(@{word='React';start=0},@{word='Final';start=1740}) @('checkpoint','technology lesson'))
)
$manifest = Join-Path $OutputDirectory 'manifest.json'
$fixtures | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $manifest -Encoding UTF8
Write-Output 'Prepared seven technical fixtures, including public synthetic Vietnamese, concatenated mixed speech, noise, silence and late speech in a 29-minute file.'
Write-Output $manifest
