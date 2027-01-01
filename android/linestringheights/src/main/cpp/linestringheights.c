/*
 * Ascent and descent of a line, as an SQLite extension.
 *
 * Replaces UphillHeight, DownhillHeight and UpDownHeight (and their ST_ names)
 * of SpatiaLite, with the same results. Those of version 5.0 never free their
 * copy of the line: each query leaks the size of all lines it reads. That is
 * fixed in 5.1. These here read the altitudes straight from the blob.
 *
 * Load it after libspatialite.
 *
 * Format of the blob: https://www.gaia-gis.it/gaia-sins/BLOB-Geometry.html
 */

#include <stdint.h>
#include <string.h>

#include "sqlite3ext.h"
SQLITE_EXTENSION_INIT1

#define OFFSET_TYPE 39
#define OFFSET_COUNT 43
#define OFFSET_POINTS 47

#define MARK_START 0x00
#define MARK_MBR_END 0x7C
#define MARK_END 0xFE
#define LITTLE_ENDIAN_BLOB 0x01

enum { UPHILL, DOWNHILL, BOTH };

static uint32_t read_uint32(const unsigned char *p, int is_little) {
	return is_little
		? (uint32_t) p[0] | (uint32_t) p[1] << 8 | (uint32_t) p[2] << 16 | (uint32_t) p[3] << 24
		: (uint32_t) p[3] | (uint32_t) p[2] << 8 | (uint32_t) p[1] << 16 | (uint32_t) p[0] << 24;
}

static double read_double(const unsigned char *p, int is_little) {
	uint64_t low = read_uint32(is_little ? p : p + 4, is_little);
	uint64_t high = read_uint32(is_little ? p + 4 : p, is_little);
	uint64_t bits = high << 32 | low;
	double value;
	memcpy(&value, &bits, sizeof value);
	return value;
}

static double read_float(const unsigned char *p, int is_little) {
	uint32_t bits = read_uint32(p, is_little);
	float value;
	memcpy(&value, &bits, sizeof value);
	return value;
}

/* Returns 0 when the blob is not a single line. */
static int get_heights(const unsigned char *blob, int size, double *up, double *down) {
	*up = 0;
	*down = 0;
	if (blob == NULL || size <= OFFSET_POINTS || blob[0] != MARK_START ||
		blob[OFFSET_TYPE - 1] != MARK_MBR_END || blob[size - 1] != MARK_END) {
		return 0;
	}
	int is_little = blob[1] == LITTLE_ENDIAN_BLOB;

	/* Sizes of a point. In compressed lines, those between the first and the
	 * last one hold the differences to the point before, as floats. */
	int full, middle, has_z;
	uint32_t type = read_uint32(blob + OFFSET_TYPE, is_little);
	switch (type) {
		case 2: full = middle = 16; has_z = 0; break;              /* XY */
		case 1002: full = middle = 24; has_z = 1; break;           /* XYZ */
		case 2002: full = middle = 24; has_z = 0; break;           /* XYM */
		case 3002: full = middle = 32; has_z = 1; break;           /* XYZM */
		case 1000002: full = 16; middle = 8; has_z = 0; break;     /* compressed */
		case 1001002: full = 24; middle = 12; has_z = 1; break;
		case 1002002: full = 24; middle = 16; has_z = 0; break;
		case 1003002: full = 32; middle = 20; has_z = 1; break;
		default: return 0;
	}

	uint32_t count = read_uint32(blob + OFFSET_COUNT, is_little);
	if (count < 2) {
		return 0;
	}
	uint64_t needed = (uint64_t) OFFSET_POINTS + 2 * (uint64_t) full + (uint64_t) (count - 2) * (uint64_t) middle + 1;
	if (needed > (uint64_t) size) {
		return 0;
	}
	if (!has_z) {
		return 1;
	}

	const unsigned char *p = blob + OFFSET_POINTS;
	double last = read_double(p + 16, is_little);
	p += full;
	for (uint32_t i = 1; i < count; i++) {
		int is_difference = middle != full && i < count - 1;
		double z = is_difference ? last + read_float(p + 8, is_little) : read_double(p + 16, is_little);
		p += i < count - 1 ? middle : full;
		if (z > last) {
			*up += z - last;
		} else {
			*down += last - z;
		}
		last = z;
	}
	return 1;
}

static void heights_function(sqlite3_context *context, int argc, sqlite3_value **argv) {
	double up, down;
	(void) argc;
	if (sqlite3_value_type(argv[0]) != SQLITE_BLOB) {
		sqlite3_result_null(context);
		return;
	}
	const unsigned char *blob = sqlite3_value_blob(argv[0]);
	if (!get_heights(blob, sqlite3_value_bytes(argv[0]), &up, &down)) {
		sqlite3_result_null(context);
		return;
	}
	switch ((int) (intptr_t) sqlite3_user_data(context)) {
		case UPHILL: sqlite3_result_double(context, up); break;
		case DOWNHILL: sqlite3_result_double(context, down); break;
		default: sqlite3_result_double(context, up + down);
	}
}

__attribute__((visibility("default")))
int sqlite3_linestringheights_init(sqlite3 *db, char **error, const sqlite3_api_routines *api) {
	static const struct {
		const char *name;
		int result;
	} functions[] = {
		{"UphillHeight", UPHILL},
		{"ST_UphillHeight", UPHILL},
		{"DownhillHeight", DOWNHILL},
		{"ST_DownhillHeight", DOWNHILL},
		{"UpDownHeight", BOTH},
		{"ST_UpDownHeight", BOTH},
	};
	(void) error;
	SQLITE_EXTENSION_INIT2(api);
	for (size_t i = 0; i < sizeof functions / sizeof functions[0]; i++) {
		int status = sqlite3_create_function_v2(
			db, functions[i].name, 1, SQLITE_UTF8 | SQLITE_DETERMINISTIC | SQLITE_INNOCUOUS,
			(void *) (intptr_t) functions[i].result, heights_function, NULL, NULL, NULL);
		if (status != SQLITE_OK) {
			return status;
		}
	}
	return SQLITE_OK;
}
