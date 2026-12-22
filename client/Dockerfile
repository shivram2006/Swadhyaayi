# Stage 1: Build (requires repo root build context: context: .)
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY client/package*.json ./client/

RUN npm install --workspace=client

COPY client ./client

ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL

WORKDIR /app/client
RUN npm run build

# Stage 2: Nginx Static Server with strict security headers
FROM nginx:alpine AS runner

COPY --from=builder /app/client/dist /usr/share/nginx/html

# Note: add_header inside a location block cancels inherited server-level headers, so repeat them in /assets/.
RUN printf 'server {\n\
    listen 80;\n\
    add_header X-Frame-Options "SAMEORIGIN" always;\n\
    add_header X-Content-Type-Options "nosniff" always;\n\
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;\n\
    add_header Permissions-Policy "camera=(), geolocation=(), microphone=(self)" always;\n\
    add_header Content-Security-Policy "default-src '\''self'\''; script-src '\''self'\'' https://checkout.razorpay.com; style-src '\''self'\'' '\''unsafe-inline'\''; font-src '\''self'\'' data:; img-src '\''self'\'' data: blob: https:; media-src '\''self'\'' blob:; connect-src '\''self'\'' https://api.razorpay.com; frame-src '\''self'\'' https://api.razorpay.com https://checkout.razorpay.com; frame-ancestors '\''self'\''; base-uri '\''self'\''; form-action '\''self'\''; object-src '\''none'\''" always;\n\
    location / {\n\
        root /usr/share/nginx/html;\n\
        index index.html index.htm;\n\
        try_files $uri $uri/ /index.html;\n\
    }\n\
    location /assets/ {\n\
        root /usr/share/nginx/html;\n\
        expires 1y;\n\
        add_header Cache-Control "public, no-transform" always;\n\
        add_header X-Frame-Options "SAMEORIGIN" always;\n\
        add_header X-Content-Type-Options "nosniff" always;\n\
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;\n\
        add_header Permissions-Policy "camera=(), geolocation=(), microphone=(self)" always;\n\
        add_header Content-Security-Policy "default-src '\''self'\''; script-src '\''self'\'' https://checkout.razorpay.com; style-src '\''self'\'' '\''unsafe-inline'\''; font-src '\''self'\'' data:; img-src '\''self'\'' data: blob: https:; media-src '\''self'\'' blob:; connect-src '\''self'\'' https://api.razorpay.com; frame-src '\''self'\'' https://api.razorpay.com https://checkout.razorpay.com; frame-ancestors '\''self'\''; base-uri '\''self'\''; form-action '\''self'\''; object-src '\''none'\''" always;\n\
    }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
