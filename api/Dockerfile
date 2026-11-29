# ══════════════════════════════════════════════════════════════════════
#  moaum-api — the Spring Boot service.
#
#  Built from the REPOSITORY ROOT (docker build -f api/Dockerfile .; on
#  Railway, RAILWAY_DOCKERFILE_PATH=api/Dockerfile with no root directory), so
#  that the runtime image can carry db/ as well: this service owns the
#  schema, and Railway runs `bash db/migrate.sh` from inside this image as
#  the pre-deploy command before a new version is allowed to serve. On AWS
#  the deploy workflow runs the same script as a one-off ECS task.
#
#  Two stages: Maven builds the jar; a JRE image runs it. The runtime
#  image carries the postgresql client for the migrations, curl for the
#  container health check, and nothing else. It runs as an unprivileged
#  user.
# ══════════════════════════════════════════════════════════════════════
FROM eclipse-temurin:21-jdk AS build
WORKDIR /build

# dependencies first, so a source change does not re-download the world
COPY api/mvnw api/pom.xml ./
COPY api/.mvn .mvn
RUN chmod +x mvnw && ./mvnw -B -ntp -q dependency:go-offline || true

COPY api/src src
RUN ./mvnw -B -ntp -q -DskipTests package \
 && mv target/portal-api-*.jar target/app.jar

# ── runtime ───────────────────────────────────────────────────────────
FROM eclipse-temurin:21-jre

# Ubuntu's own archive first. If it does not answer, apt is pointed at azure.archive.ubuntu.com, Microsoft's mirror of the same archive
# (every suite, the same signed InRelease: apt checks the packages against Ubuntu's keys either way), and tries again. Canonical's archive
# and security hosts were unreachable for hours on 29 November 2026, from the GitHub runners and from outside them, while the mirrors answered:
# every image build failed at this step. apt-get update alone would not notice (it ends with warnings and exit 0, and the install then finds
# no package), so --error-on=any makes an index that cannot be fetched an error, and the timeouts keep a dead host from holding the build.
RUN set -e; \
    apt_update() { apt-get -o Acquire::Retries=1 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 --error-on=any update; }; \
    if ! apt_update; then \
        echo "Ubuntu's archive did not answer: apt is pointed at azure.archive.ubuntu.com"; \
        sed -i -e 's#http://archive\.ubuntu\.com/ubuntu#http://azure.archive.ubuntu.com/ubuntu#g' \
               -e 's#http://security\.ubuntu\.com/ubuntu#http://azure.archive.ubuntu.com/ubuntu#g' \
               /etc/apt/sources.list.d/ubuntu.sources /etc/apt/sources.list 2>/dev/null || true; \
        apt_update; \
    fi; \
    apt-get -o Acquire::Retries=3 install -y --no-install-recommends postgresql-client ca-certificates curl; \
    rm -rf /var/lib/apt/lists/*; \
    useradd --system --uid 10001 --user-group --home-dir /app --shell /usr/sbin/nologin portal

WORKDIR /app

# the migrations, the read-only verification, and the runner (pre-deploy)
COPY --chown=portal:portal db/V*.sql db/verify.sql db/migrate.sh db/demo.sql db/demo.sh ./db/
RUN chmod +x ./db/migrate.sh ./db/demo.sh

COPY --from=build --chown=portal:portal /build/target/app.jar ./app.jar

# The JVM sizes itself to the container rather than to the host.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom"
ENV PORT=8081
EXPOSE 8081

USER portal

# Railway and ECS set PORT; the service reads it. The migrations run as a
# pre-deploy command (api/railway.json) or the ECS migrate task, never at
# container start.
CMD ["java", "-jar", "app.jar"]
