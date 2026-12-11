Java setup tends to go wrong in the same places: the wrong JDK on your path, Maven and Gradle that don't agree, and an editor pointed at neither. This template sorts all of that out and lets you switch Java versions per project, so an old service on 21 and a new one on 25 can live side by side.

It also adds a few shortcuts for the commands you'd otherwise type all day. `sb-new` creates a Spring Boot project with the usual web, JPA and PostgreSQL starters, then `sbr`, `sbb` and `sbt` run, build and test it.

Need a database for that app? Answer yes to the local databases question and PostgreSQL (or MySQL, Redis, MongoDB) runs in Docker on your machine.

Works on macOS and on Debian or Ubuntu.
