# ScaleMint database changes

Apply numbered scripts in order to the existing ScaleMint PostgreSQL database with `psql -v ON_ERROR_STOP=1 -f <script>`, using a database role authorized to create indexes. Run concurrent index scripts outside a transaction. Record the script name and applied date with the deployment. Verify that the new indexes are valid in `pg_index` after applying the script.

Keep repository queries scoped to the authorized workspace before filtering or paging. Add an index migration when measured query plans show that an important query needs one. The existing Hibernate schema setup remains in use for Eclipse development. Baseline the complete schema in a migration tool before turning off automated schema updates in an existing environment.
