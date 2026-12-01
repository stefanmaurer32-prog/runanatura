
      </div>


      {/* SPEICHERN UND VERÖFFENTLICHEN */}

      <div
        style={{
          ...panel,
          position: 'sticky',
          bottom: '10px',
          zIndex: 10,
          background: colors.cream,
          boxShadow:
            '0 4px 20px rgba(0,0,0,0.10)'
        }}
      >

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '15px'
          }}
        >

          <button
            type="button"
            disabled={busy || readOnly}
            onClick={() =>
              void saveOffer('draft')
            }
            style={{
              ...button,
              background: 'transparent',
              border: '1px solid #536B32',
              color: colors.olive,
              opacity:
                busy || readOnly ? 0.5 : 1
            }}
          >

            {busy

              ? 'Bitte warten ...'

              : form.status === 'published'

                ? 'In Entwurf zurücksetzen'

                : 'Entwurf speichern'}

          </button>

          <button
            type="button"
            disabled={busy || readOnly}
            onClick={() =>
              void saveOffer('published')
            }
            style={{
              ...button,
              opacity:
                busy || readOnly ? 0.5 : 1
            }}
          >

            {busy

              ? 'Bitte warten ...'

              : form.status === 'published'

                ? 'Änderungen veröffentlichen'

                : 'Angebot veröffentlichen'}

          </button>

          <Link
            href="/admin/angebote"
            onClick={event => {

              if (
                busy ||
                (
                  dirty &&
                  !window.confirm(
                    'Ungespeicherte Änderungen verwerfen?'
                  )
                )
              ) {

                event.preventDefault();

              }

            }}
            style={{
              ...button,
              background: colors.brown
            }}
          >
            Zurück zur Übersicht
          </Link>

        </div>

      </div>


      {/* ABSCHLUSS */}

      <p
        style={{
          textAlign: 'center',
          fontSize: '13px',
          color: colors.olive
        }}
      >
        RUNA NATURA · Angebotsverwaltung
      </p>

    </section>

  );

