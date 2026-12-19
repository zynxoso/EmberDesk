# Each section is a separate read-only query. The host supplies only selected sections.
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$WarningPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
function emit($obj){[Console]::WriteLine(($obj|ConvertTo-Json -Depth 6 -Compress))}
function query($key,[scriptblock]$block){
 emit @{start=$key}
 try{
  $rows=@(& $block | Select-Object -First 3001)
  $state=if(!$rows.Count){'Unavailable'}elseif($rows.Count -gt 3000){'Truncated'}else{'Collected'}
  if($state -eq 'Truncated'){$rows=$rows[0..2999]}
  emit @{key=$key;rows=$rows;state=$state}
 }catch{
  $state=if($_.Exception -is [UnauthorizedAccessException] -or $_.CategoryInfo.Category -in 'PermissionDenied','SecurityError' -or $_.Exception.HResult -in -2147024891,-2147217405 -or $_.Exception.Message -match 'Access is denied|Access denied|Administrator privilege'){'Access Restricted'}elseif($_.Exception.Message -eq 'N/A'){'Not Applicable'}else{'Unavailable'}
  emit @{key=$key;state=$state;rows=@();reason=$_.FullyQualifiedErrorId.Split(',')[0].Substring(0,[Math]::Min(64,$_.FullyQualifiedErrorId.Split(',')[0].Length))}
 }
}
function dateText($d){if($d){$d.ToString('yyyy-MM-dd HH:mm:ss')}}
function item($n,$v){[ordered]@{Property=$n;Value="$v"}}
#@ Device
$c=Get-CimInstance Win32_ComputerSystem
$o=Get-CimInstance Win32_OperatingSystem
$b=Get-CimInstance Win32_BIOS -ErrorAction SilentlyContinue
[ordered]@{Computer=$c.Name;Manufacturer=$c.Manufacturer;Model=$c.Model;Serial=$b.SerialNumber;Windows=$o.Caption;Build=$o.BuildNumber;Version=$o.Version;Boot=dateText $o.LastBootUpTime;Installed=dateText $o.InstallDate;Interactive=$c.UserName;Domain=$c.PartOfDomain;Organization=$c.Domain;Type=$c.PCSystemType;RAM=$c.TotalPhysicalMemory;BIOS=$b.SMBIOSBIOSVersion;FirmwareDate=dateText $b.ReleaseDate}
#@ Identity
$id=[Security.Principal.WindowsIdentity]::GetCurrent()
$admin=($id.Groups.Value -contains 'S-1-5-32-544')
$src=$null
try{$src=(Get-LocalUser -SID $id.User).PrincipalSource.ToString()}catch{$src=$null}
if(!$src){
 
 if($id.User.Value.StartsWith('S-1-12-1-')){$src='AzureAD'}
 elseif($id.Groups.Value -contains 'S-1-5-113'){$src='Local'}
 elseif($id.User.AccountDomainSid -and $id.User.Value.StartsWith('S-1-5-21-') -and (Get-CimInstance Win32_ComputerSystem).PartOfDomain -and (Get-CimInstance Win32_UserAccount -Filter 'LocalAccount=True' | Where-Object {$_.SID.StartsWith($id.User.AccountDomainSid.Value)} | Measure-Object).Count -eq 0){$src='ActiveDirectory'}
}
[ordered]@{Process=$id.Name;Source=$src;Administrator=$admin;Profile=$env:USERPROFILE;Session=[Diagnostics.Process]::GetCurrentProcess().SessionId;Authentication=$id.AuthenticationType}
#@ Volumes
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3'|ForEach-Object{[ordered]@{Drive=$_.DeviceID;System=($_.DeviceID -eq $env:SystemDrive);Format=$_.FileSystem;Size=$_.Size;Free=$_.FreeSpace;Status=$_.Status}}
#@ Network
[Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()|Where-Object NetworkInterfaceType -ne Loopback|ForEach-Object{
 $p=$_.GetIPProperties();$dhcp=$null
 try{$dhcp=$p.GetIPv4Properties().IsDhcpEnabled}catch{}
 $ip=@($p.UnicastAddresses|Where-Object {$_.Address.AddressFamily -eq 'InterNetwork'})
 [ordered]@{Adapter=$_.Name;Status="$($_.OperationalStatus)";Type="$($_.NetworkInterfaceType)";IPv4=($ip|ForEach-Object {$_.Address.ToString()}) -join ', ';Mask=($ip|ForEach-Object {if($_.IPv4Mask){$_.IPv4Mask.ToString()}}) -join ', ';Gateway=($p.GatewayAddresses|ForEach-Object {$_.Address.ToString()}) -join ', ';DNS=($p.DnsAddresses|ForEach-Object {$_.ToString()}) -join ', ';DHCP=$dhcp;Mbps=[math]::Round($_.Speed/1e6);MAC=$_.GetPhysicalAddress().ToString();Description=$_.Description}
}
#@ Restart
[ordered]@{Servicing=Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending';Update=Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired'}
#@ Join
$r=@{}
& "$env:SystemRoot\System32\dsregcmd.exe" /status | ForEach-Object{if($_ -match '^\s*(AzureAdJoined|DomainJoined|WorkplaceJoined|EnterpriseJoined)\s*:\s*(YES|NO)\s*$'){$r[$matches[1]]=($matches[2] -eq 'YES')}}
if($r.Count){$r}
#@ Profile
Get-NetConnectionProfile | Select-Object InterfaceAlias,NetworkCategory,@{n='IPv4';e={"$($_.IPv4Connectivity)"}},@{n='IPv6';e={"$($_.IPv6Connectivity)"}}
#@ Processor
Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed,CurrentClockSpeed,Status
#@ Board
Get-CimInstance Win32_BaseBoard | Select-Object Manufacturer,Product,Version
Get-CimInstance Win32_SystemEnclosure | Select-Object Manufacturer,@{n='AssetTag';e={$_.SMBIOSAssetTag}}
#@ Memory
Get-CimInstance Win32_PhysicalMemory | Select-Object BankLabel,Capacity,Speed,Manufacturer,PartNumber,ConfiguredClockSpeed
#@ Graphics
Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion,CurrentHorizontalResolution,CurrentVerticalResolution,CurrentRefreshRate,Status
#@ Policy
Get-WinEvent -LogName Microsoft-Windows-GroupPolicy/Operational -MaxEvents 8|Select-Object Id,LevelDisplayName,@{n='Time';e={dateText $_.TimeCreated}}
#@ Management
Get-CimInstance -Namespace root\cimv2\mdm\dmmap -ClassName MDM_DevDetail_Ext01 -Property InstanceID,ParentID | Select-Object InstanceID,ParentID
#@ Processes
$map=@{}
Get-Process | ForEach-Object{$map[$_.Id]=$_}
$n=[Environment]::ProcessorCount
Get-CimInstance Win32_PerfFormattedData_PerfProc_Process|Where-Object IDProcess -gt 0|ForEach-Object{
 $p=$map[[int]$_.IDProcess]
 [ordered]@{Name=$_.Name;PID=$_.IDProcess;'CPU %'=[math]::Round($_.PercentProcessorTime/$n,1);'Private MiB'=[math]::Round($_.WorkingSetPrivate/1MB,1);'IO B/s'=$_.IODataBytesPersec;Responding=if($p.MainWindowHandle){$p.Responding}}
}|Sort-Object 'CPU %' -Descending
#@ Throughput
$d=Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk -Filter "Name='_Total'"
$m=Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
$net=Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface|Measure-Object BytesTotalPersec -Sum
[ordered]@{'Disk B/s'=$d.DiskBytesPersec;'Disk idle %'=$d.PercentIdleTime;'Network B/s'=$net.Sum;'Page reads/s'=$m.PageReadsPersec}
#@ Disks
Get-PhysicalDisk|Select-Object FriendlyName,@{n='Health';e={"$($_.HealthStatus)"}},@{n='Media';e={"$($_.MediaType)"}},@{n='Bus';e={"$($_.BusType)"}},Size
#@ Reliability
Get-PhysicalDisk|Get-StorageReliabilityCounter|Select-Object DeviceId,Temperature,Wear,ReadErrorsUncorrected,WriteErrorsUncorrected,PowerOnHours
#@ Encryption
Get-CimInstance -Namespace root\cimv2\Security\MicrosoftVolumeEncryption -Class Win32_EncryptableVolume -Property DriveLetter,ProtectionStatus |Select-Object DriveLetter,@{n='Protection';e={@('Off','On','Unknown')[$_.ProtectionStatus]}}
#@ Space
foreach($dir in @($env:TEMP,"$env:USERPROFILE\Downloads",($env:LOCALAPPDATA+'\Packages'))){
 if(!(Test-Path -LiteralPath $dir) -or ((Get-Item -LiteralPath $dir -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)){continue}
 $stack=[Collections.Generic.Stack[string]]::new(); $stack.Push($dir)
 $size=0L;$skip=0;$count=0
 while($stack.Count -and $count -lt 60000){
 try{foreach($x in Get-ChildItem -LiteralPath $stack.Pop() -Force){
 if($x.Attributes -band [IO.FileAttributes]::ReparsePoint){$skip++;continue}
 if($x.PSIsContainer){$stack.Push($x.FullName)}else{$size+=$x.Length;$count++}
 }}catch{$skip++}
 }
 [ordered]@{Folder=$dir;Size=$size;Files=$count;Skipped=$skip;Partial=($stack.Count -gt 0 -or $skip -gt 0)}
}
#@ Battery
$bat=Get-CimInstance Win32_Battery
if(!$bat){throw 'N/A'}
$bat|Select-Object Name,EstimatedChargeRemaining,BatteryStatus,EstimatedRunTime
#@ Capacity
if(!(Get-CimInstance Win32_Battery)){throw 'N/A'}
foreach($b in Get-CimInstance -Namespace root\wmi BatteryStaticData){
 $f=Get-CimInstance -Namespace root\wmi BatteryFullChargedCapacity|Where-Object InstanceName -eq $b.InstanceName
 $cy=Get-CimInstance -Namespace root\wmi BatteryCycleCount -ErrorAction SilentlyContinue|Where-Object InstanceName -eq $b.InstanceName
 [ordered]@{Design=$b.DesignedCapacity;Full=$f.FullChargedCapacity;Cycles=$cy.CycleCount;Health=if($b.DesignedCapacity -gt 0 -and $f.FullChargedCapacity -gt 0){[math]::Round(100*$f.FullChargedCapacity/$b.DesignedCapacity)}}
}
#@ Power
& "$env:SystemRoot\System32\powercfg.exe" /getactivescheme | ForEach-Object {item 'Plan' $_}
& "$env:SystemRoot\System32\powercfg.exe" /a | Where-Object {$_ -match '\S'}|ForEach-Object{item 'Sleep' $_.Trim()}
#@ Wireless
& "$env:SystemRoot\System32\netsh.exe" wlan show interfaces | ForEach-Object{if($_ -match '^\s*([^:]+?)\s*:\s*(.*)$'){item $matches[1].Trim() $matches[2]}}
#@ VPN
Get-VpnConnection | Select-Object Name,@{n='Connection';e={"$($_.ConnectionStatus)"}},SplitTunneling,@{n='Tunnel';e={"$($_.TunnelType)"}}
#@ Proxy
$p=Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings'
[ordered]@{Manual=[bool]$p.ProxyEnable;AutoConfig=[bool]$p.AutoConfigURL}
#@ Counters
Get-NetAdapterStatistics | Select-Object Name,ReceivedPacketErrors,OutboundPacketErrors,ReceivedDiscardedPackets,OutboundDiscardedPackets
#@ Gateway
$g=[Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()|Where-Object OperationalStatus -eq Up | ForEach-Object{$_.GetIPProperties().GatewayAddresses.Address}|Where-Object AddressFamily -eq InterNetwork|Select-Object -First 1
if($g){[ordered]@{Gateway="$g";Echo="$(([Net.NetworkInformation.Ping]::new().Send($g,1500)).Status)"}}
#@ DNS
[ordered]@{Host='www.microsoft.com';Addresses=([Net.Dns]::GetHostAddresses('www.microsoft.com').Count)}
#@ HTTPS
$req=[Net.WebRequest]::Create('https://www.microsoft.com/')
$req.Method='HEAD';$req.Timeout=4500;$req.AllowAutoRedirect=$false;$req.UseDefaultCredentials=$false
$res=$req.GetResponse()
try{[ordered]@{Host='www.microsoft.com';HTTP=[int]$res.StatusCode}}finally{$res.Dispose()}
#@ Spooler
Get-Service Spooler | Select-Object Name,@{n='State';e={"$($_.Status)"}},@{n='Mode';e={"$($_.StartType)"}}
#@ Printers
Get-CimInstance Win32_Printer|Select-Object Name,Default,Network,WorkOffline,DriverName,PrinterStatus,DetectedErrorState
#@ Queues
Get-CimInstance Win32_PerfFormattedData_Spooler_PrintQueue|Select-Object Name,Jobs,JobErrors,NotReadyErrors
#@ Peripherals
Get-CimInstance Win32_PnPEntity -Filter "Present=True" |Where-Object PNPClass -in 'AudioEndpoint','Media','USB','Monitor','Bluetooth','Image','Camera','HIDClass','Display'|Select-Object Name,PNPClass,Status,ConfigManagerErrorCode
#@ Devices
Get-CimInstance Win32_PnPEntity -Filter "Present=True"|Select-Object Name,PNPClass,Status,ConfigManagerErrorCode,Manufacturer
#@ Drivers
Get-CimInstance Win32_PnPSignedDriver |Select-Object DeviceName,DeviceClass,DriverProviderName,DriverVersion,@{n='Date';e={dateText $_.DriverDate}},IsSigned
#@ Services
Get-CimInstance Win32_Service | Select-Object DisplayName,Name,State,StartMode,ExitCode,ServiceSpecificExitCode
#@ Applications
foreach($k in 'HKLM:\SOFTWARE','HKLM:\SOFTWARE\WOW6432Node','HKCU:\SOFTWARE'){
 Get-ItemProperty "$k\Microsoft\Windows\CurrentVersion\Uninstall\*" -ErrorAction SilentlyContinue |Where-Object DisplayName |ForEach-Object{
 [ordered]@{Name=$_.DisplayName;Version=$_.DisplayVersion;Publisher=$_.Publisher;Installed=$_.InstallDate;Scope=if($k.StartsWith('HKCU')){'User'}else{'Machine'};Registry=if($k.Contains('WOW')){'32-bit'}else{'Native'}}
 }}
#@ Startup
Get-CimInstance Win32_StartupCommand -Property Name,Location|Select-Object Name,Location
#@ Activation
Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL" -Property Name,LicenseStatus|Select-Object Name,@{n='License';e={@('Unlicensed','Licensed','Initial grace','Additional grace','Non-genuine grace','Notification','Extended grace')[$_.LicenseStatus]}}
#@ Updates
$s=(New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher()
$n=[math]::Min(60,$s.GetTotalHistoryCount())
if($n){$s.QueryHistory(0,$n)|ForEach-Object{[ordered]@{Title=$_.Title;Time=dateText $_.Date;Result=@('Not started','In progress','Succeeded','With errors','Failed','Aborted')[[int]$_.ResultCode];Operation=[int]$_.Operation;Code=$_.HResult}}}
#@ Clock
& "$env:SystemRoot\System32\w32tm.exe" /query /status |ForEach-Object{if($_ -match '^([^:]+):\s*(.*)$'){item $matches[1] $matches[2]}}
#@ Recovery
& "$env:SystemRoot\System32\reagentc.exe" /info |ForEach-Object{if($_ -match '^\s*([^:]+):\s*(.+)$'){item $matches[1] $matches[2]}}
#@ Antivirus
Get-CimInstance -Namespace root\SecurityCenter2 AntivirusProduct -Property displayName,productState|Select-Object displayName,productState
#@ Defender
Get-MpComputerStatus|Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureAge,AMRunningMode,IsTamperProtected
#@ Firewall
Get-NetFirewallProfile -PolicyStore ActiveStore|Select-Object Name,@{n='Enabled';e={"$($_.Enabled)"}},PolicyStoreSourceType
#@ Security
item 'UAC enabled' (Get-ItemPropertyValue 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' EnableLUA)
try{item 'Firmware' (Get-ComputerInfo -Property BiosFirmwareType).BiosFirmwareType}catch{item 'Firmware' 'Unknown'}
item 'Defender policy key' (Test-Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows Defender')
#@ SecureBoot
item 'Secure Boot' (Confirm-SecureBootUEFI)
#@ TPM
Get-CimInstance -Namespace root\cimv2\Security\MicrosoftTpm Win32_Tpm|Select-Object SpecVersion,IsEnabled_InitialValue,IsActivated_InitialValue
#@ Events
foreach($log in 'System','Application'){
 try{
 Get-WinEvent -FilterHashtable @{LogName=$log;Level=1,2;StartTime=(Get-Date).AddSeconds(-$lookback)} -MaxEvents 1000|ForEach-Object{
 [ordered]@{Log=$log;Provider=$_.ProviderName;ID=$_.Id;Level=$_.LevelDisplayName;Time=dateText $_.TimeCreated;Record=$_.RecordId;Epoch=([DateTimeOffset]$_.TimeCreated).ToUnixTimeSeconds()}
 }
 }catch{if($_.FullyQualifiedErrorId -notlike 'NoMatchingEventsFound*'){throw}}
}



