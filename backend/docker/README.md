# Docker Code Execution

Python code runs inside **isolated, disposable Docker containers** instead of directly on the host. Each `POST /run` request:

1. Writes user code to a temporary folder
2. Starts a new container with resource limits
3. Runs `python code.py` inside the container
4. Captures stdout/stderr, then removes the container

## Security & resource limits

| Setting | Default | Description |
| -------- | ------- | ----------- |
| `--network none` | — | No network access inside the container |
| `--read-only` | — | Root filesystem is read-only |
| `--memory` | `128m` | RAM limit (no swap beyond this) |
| `--cpus` | `0.5` | CPU limit (half of one core) |
| `--pids-limit` | `50` | Max processes (reduces fork bombs) |
| `--security-opt no-new-privileges` | — | Blocks privilege escalation |
| Timeout | `5s` | Server kills the container after 5 seconds |

Configure limits in `backend/.env`:

```env
DOCKER_PYTHON_IMAGE=online-code-editor-python:latest
DOCKER_MEMORY_LIMIT=128m
DOCKER_CPU_LIMIT=0.5
DOCKER_PIDS_LIMIT=50
```

## Prerequisites

1. **Install Docker**
   - Windows / macOS: [Docker Desktop](https://www.docker.com/products/docker-desktop/)
   - Linux: Docker Engine (`sudo apt install docker.io` or equivalent)

2. **Start Docker** — Docker Desktop must be running (whale icon in the system tray).

3. **Verify Docker works:**

   ```bash
   docker --version
   docker info
   ```

## Build the Python runner image

From the `backend` folder:

```bash
cd backend
npm run docker:build
```

Or manually:

```bash
docker build -t online-code-editor-python:latest ./docker/python-runner
```

This builds a small **Python 3.12 Alpine** image that runs as a non-root user (`runner`).

### Confirm the image exists

```bash
docker images online-code-editor-python
```

You should see `online-code-editor-python` with tag `latest`.

## Test the container manually

Create a sample script and run it the same way the backend does:

```bash
mkdir /tmp/code-test
echo 'print("Hello from Docker")' > /tmp/code-test/code.py

docker run --rm \
  --network none \
  --memory 128m \
  --memory-swap 128m \
  --cpus 0.5 \
  --pids-limit 50 \
  --security-opt no-new-privileges \
  --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  -v /tmp/code-test:/code:ro \
  -w /code \
  online-code-editor-python:latest \
  code.py
```

**Windows (PowerShell)** — use your temp path with forward slashes:

```powershell
mkdir $env:TEMP\code-test
Set-Content -Path "$env:TEMP\code-test\code.py" -Value 'print("Hello from Docker")'

docker run --rm --network none --memory 128m --memory-swap 128m --cpus 0.5 --pids-limit 50 --security-opt no-new-privileges --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m -v "${env:TEMP}/code-test:/code:ro" -w /code online-code-editor-python:latest code.py
```

Expected output:

```
Hello from Docker
```

## Run the backend

```bash
cd backend
npm install
npm run dev
```

On startup you should see:

```
Docker ready for isolated code execution
  Image: online-code-editor-python:latest | Memory: 128m | CPUs: 0.5
```

If Docker is not running:

```
Warning: Docker is not available. Code execution will fail until Docker is running.
```

## Troubleshooting

| Problem | Fix |
| -------- | --- |
| `Docker image not found` | Run `npm run docker:build` in `backend/` |
| `Docker is not installed or not available on PATH` | Install Docker Desktop and ensure `docker` is on PATH |
| `Cannot connect to the Docker daemon` | Start Docker Desktop / `sudo systemctl start docker` |
| Volume mount errors on Windows | Enable file sharing for your drive in Docker Desktop settings |
| `memory limit exceeded` / exit code 137 | User code used more than `DOCKER_MEMORY_LIMIT` |

## Rebuild after Dockerfile changes

If you edit `docker/python-runner/Dockerfile`:

```bash
npm run docker:build
```

Then restart the backend.
