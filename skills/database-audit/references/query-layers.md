# Query layers

For each layer: where N+1 loops hide, how to see the SQL without a database, and where the schema lives. Do not run a command of the layer that connects to a database or loads `.env` files. Many CLI tools and migration config files do both.

| Layer | Where N+1 hides | SQL without a database | Schema |
| --- | --- | --- | --- |
| Kysely | Each query is explicit. Look for a repository function that runs one query and that a loop calls. | `query.compile().sql` on a Kysely instance with `DummyDriver` | Migration files, and types from `kysely-codegen` or hand-written table interfaces |
| Drizzle | A loop that calls `db.select()` or `db.query.<table>.findFirst()` for each item. A relational query with `with` is one statement. | `query.toSQL()` on a query builder | TypeScript schema files, usually `schema.ts`, and the SQL migrations of `drizzle-kit` |
| Prisma | A loop that calls `findUnique` or `findFirst`, and nested `include` levels. In Prisma 5 to 7, each relation level is a separate query by default. With the `relationJoins` preview feature (5.8.0 for PostgreSQL, 5.10.0 for MySQL), the default is `relationLoadStrategy: "join"`, which is one statement. | None. Read the Prisma calls. The SQL migrations in `prisma/migrations` show the DDL. | `prisma/schema.prisma` and `prisma/migrations` |
| SQLAlchemy | Lazy loading is the default (`lazy="select"`). Access to a relationship inside a loop runs one query for each item. The fix is `selectinload` or `joinedload`. | `str(stmt.compile(dialect=postgresql.dialect()))`, or the dialect of the project | Model classes, and Alembic files in `alembic/versions` |
| TypeORM | Lazy relations (a `Promise` property) awaited inside a loop. Eager relations load on each read, also when the caller does not need them. | `queryBuilder.getSql()` or `getQueryAndParameters()` | Entity classes and the migrations folder. If the data source sets `synchronize: true`, the schema comes from the entities. Report that as a risk. |

## Signs in any layer

- A loop or `Promise.all` over a list, with an `await` of a database call inside
- A GraphQL resolver for a field of a list type without a DataLoader or another batch loader
- A serializer or a view that reads a relationship of each item
- A count query and a list query that read the same rows

The Prisma CLI, the Alembic `env.py`, the TypeORM data source, and `drizzle.config.ts` often read `.env` or `DATABASE_URL`. Read these config files, not `.env`, and do not run them.
