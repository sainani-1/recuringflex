FROM maven:3.9.9-eclipse-temurin-21 AS builder

WORKDIR /workspace
COPY . ./backend
RUN cd backend && chmod +x mvnw && sed -i 's/\r$//' mvnw && ./mvnw -B package -DskipTests

FROM eclipse-temurin:21-jre

ARG JAR_MODULE
ARG PORT=8080

ENV APP_PORT=${PORT}
ENV JAR_MODULE=${JAR_MODULE}
WORKDIR /app

COPY --from=builder /workspace/backend/*/target/*.jar /app/

EXPOSE ${APP_PORT}
ENTRYPOINT ["sh", "-c", "JAR_FILE=$(ls /app/${JAR_MODULE}*.jar /app/*.jar 2>/dev/null | head -n 1); exec java -jar $JAR_FILE --server.port=${PORT:-$APP_PORT}"]
