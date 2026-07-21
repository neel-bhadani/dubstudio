FROM python:3.10-slim-bullseye

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential ffmpeg git curl unzip pkg-config \
    libsm6 libxext6 libxrender-dev && \
    rm -rf /var/lib/apt/lists/*

RUN git clone https://github.com/Rudrabha/Wav2Lip.git wav2lip_src

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip setuptools wheel
RUN pip install --no-cache-dir torch==2.4.0 torchvision==0.19.0 --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir -r requirements.txt

# Wav2Lip's face detector (S3FD) checkpoint — separate from the main model.
RUN mkdir -p wav2lip_src/face_detection/detection/sfd && \
    curl -L -o wav2lip_src/face_detection/detection/sfd/s3fd.pth \
    "https://www.adrianbulat.com/downloads/python-fan/s3fd-619a316812.pth"

# wav2lip_gan.pth is NOT baked into the image — see note below. Mount it
# at runtime via the compose volume.
RUN mkdir -p checkpoints

COPY . .

EXPOSE 8005

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8005"]