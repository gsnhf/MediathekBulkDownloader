FROM nginx:alpine

COPY index.html app.mjs search.mjs download.mjs styles.css /usr/share/nginx/html/

EXPOSE 80
