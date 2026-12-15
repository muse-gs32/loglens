// Built-in realistic sample incidents for one-click demos.
const rep = (fn, n) => Array.from({ length: n }, (_, i) => fn(i)).join('\n');

export const SAMPLES = [
  {
    id: 'docker-db', name: 'Docker: app cannot reach database',
    text: [
      '2026-12-15T21:02:11Z INFO  app starting, version 2.4.1, env=production',
      '2026-12-15T21:02:12Z INFO  listening on :8080',
      rep((i) => `2026-12-15T21:0${3 + (i % 6)}:${10 + i}Z ERROR db connection failed: dial tcp 172.18.0.3:5432: connect: connection refused (attempt ${i + 1})`, 14),
      '2026-12-15T21:04:02Z WARN  retrying database connection in 5s',
      rep((i) => `2026-12-15T21:0${4 + (i % 5)}:${20 + i}Z ERROR request failed path=/api/items status=500 error="db unavailable"`, 9),
      '2026-12-15T21:09:44Z FATAL giving up after 30 retries, exiting',
      '2026-12-15T21:09:45Z INFO  container app exited with code 1, restarting',
    ].join('\n'),
  },
  {
    id: 'disk-full', name: 'Disk full: services crash-looping',
    text: [
      'Dec 15 20:14:01 nas systemd[1]: Started Nightly backup.',
      rep((i) => `Dec 15 20:1${4 + (i % 5)}:${30 + i} nas backup[812]: ERROR write /srv/backup/snapshot-${i}.tar failed: No space left on device`, 8),
      'Dec 15 20:19:12 nas dockerd[640]: WARN failed to create container log file: no space left on device',
      rep((i) => `Dec 15 20:2${i % 10}:0${i} nas immich[991]: ERROR upload failed: ENOSPC: no space left on device, write '/data/upload/${1000 + i}.jpg'`, 11),
      'Dec 15 20:31:55 nas systemd[1]: immich.service: Main process exited, code=exited, status=1/FAILURE',
      'Dec 15 20:31:55 nas systemd[1]: immich.service: Failed with result \'exit-code\'.',
      'Dec 15 20:32:05 nas systemd[1]: immich.service: Scheduled restart job, restart counter is at 4.',
    ].join('\n'),
  },
  {
    id: 'nginx-502', name: 'Nginx 502: backend down behind proxy',
    text: [
      rep((i) => `2026/12/15 21:1${i % 10}:0${i} [error] 812#812: *${400 + i} connect() failed (111: Connection refused) while connecting to upstream, client: 192.168.1.${20 + i}, request: "GET /dashboard HTTP/2.0", upstream: "http://127.0.0.1:3000/dashboard"`, 12),
      rep((i) => `192.168.1.${20 + i} - - [15/Dec/2026:21:1${i % 10}:0${i} +0800] "GET /dashboard HTTP/2.0" 502 157 "-" "Mozilla/5.0"`, 12),
      '2026/12/15 21:20:31 [warn] 812#812: *512 upstream server temporarily disabled while connecting to upstream',
      '2026/12/15 21:21:02 [error] 812#812: *513 no live upstreams while connecting to upstream, request: "GET /api/health HTTP/2.0"',
    ].join('\n'),
  },
  {
    id: 'oom-systemd', name: 'systemd: OOM kill + restart loop',
    text: [
      'Dec 15 19:02:10 pi kernel: [123456.78] Memory cgroup out of memory: Killed process 2211 (java) total-vm:4194304kB, anon-rss:1835008kB',
      'Dec 15 19:02:10 pi systemd[1]: homeassistant.service: Main process exited, code=killed, status=9/KILL',
      'Dec 15 19:02:10 pi systemd[1]: homeassistant.service: Failed with result \'oom-kill\'.',
      rep((i) => `Dec 15 19:0${3 + i}:1${i} pi systemd[1]: homeassistant.service: Scheduled restart job, restart counter is at ${i + 1}.`, 5),
      rep((i) => `Dec 15 19:1${i}:44 pi homeassistant[33${10 + i}]: ERROR cannot allocate memory for recorder cache (attempt ${i + 1})`, 6),
      'Dec 15 19:18:02 pi systemd[1]: homeassistant.service: Start request repeated too quickly.',
    ].join('\n'),
  },
];
