import { describe, expect, it } from "vitest";
import { encode } from "../../src/api/index";
import { setupFunctionPatterns } from "../../src/layout/patterns";
import {
	applyMask,
	selectAndApplyBestMask,
	writeFormatInformation,
} from "../../src/mask/selection";
import { Matrix } from "../../src/matrix/bit-matrix";
import { getFormatInfo } from "../../src/spec/bch";
import type { EccLevel, MaskId } from "../../src/types/index";

describe("Masking", () => {
	it("should allow applying a specific mask", () => {
		const matrix = new Matrix(21);
		// Mask 0: (x+y)%2 == 0
		applyMask(matrix, 0);
		// (0,0) -> even -> flip inv (0->1)
		expect(matrix.get(0, 0)).toBe(1);
		// (0,1) -> odd -> 0
		expect(matrix.get(0, 1)).toBe(0);
	});

	it("should select the best mask", () => {
		const matrix = new Matrix(21);
		// Empty matrix -> penalty calculation will favor a mask that breaks up large white areas
		// or one that doesn't create false patterns.
		const result = selectAndApplyBestMask(matrix, "M");
		expect(result.mask).toBeGreaterThanOrEqual(0);
		expect(result.mask).toBeLessThanOrEqual(7);
		expect(result.penalties).toHaveLength(8);

		// Ensure format info was written
		// (8,0) to (8,8) area
		let formatInfoWritten = false;
		for (let i = 0; i < 9; i++) {
			if (matrix.isReserved(i, 8)) formatInfoWritten = true;
		}
		expect(formatInfoWritten).toBe(true);
	});

	it("writes bit 7 to both format-information copies (issue #1)", () => {
		const qr = encode("hello world");
		expect(qr.version).toBe(1);
		expect(qr.ecc).toBe("M");
		expect(qr.mask).toBe(5);
		expect(qr.matrix.get(8, 8)).toBe(1);
		expect(qr.matrix.get(qr.size - 8, 8)).toBe(1);
		// Fixed dark module remains dark
		expect(qr.matrix.get(8, qr.size - 8)).toBe(1);
	});

	it("writes all 15 format bits identically to both copies across all 32 (ecc, mask) pairs", () => {
		const eccLevels: EccLevel[] = ["L", "M", "Q", "H"];
		const size = 21;

		for (const ecc of eccLevels) {
			for (let m = 0; m < 8; m++) {
				const mask = m as MaskId;
				const matrix = new Matrix(size);
				setupFunctionPatterns(matrix, 1);
				writeFormatInformation(matrix, ecc, mask);

				const formatBits = getFormatInfo(ecc, mask);

				// First copy (LSB = bit 0 .. MSB = bit 14)
				const firstCopyCoords: Array<[number, number]> = [
					[8, 0],
					[8, 1],
					[8, 2],
					[8, 3],
					[8, 4],
					[8, 5],
					[8, 7],
					[8, 8],
					[7, 8],
					[5, 8],
					[4, 8],
					[3, 8],
					[2, 8],
					[1, 8],
					[0, 8],
				];

				// Second copy (LSB = bit 0 .. MSB = bit 14)
				const secondCopyCoords: Array<[number, number]> = [
					[size - 1, 8],
					[size - 2, 8],
					[size - 3, 8],
					[size - 4, 8],
					[size - 5, 8],
					[size - 6, 8],
					[size - 7, 8],
					[size - 8, 8],
					[8, size - 7],
					[8, size - 6],
					[8, size - 5],
					[8, size - 4],
					[8, size - 3],
					[8, size - 2],
					[8, size - 1],
				];

				for (let bitIdx = 0; bitIdx < 15; bitIdx++) {
					const expectedBit = ((formatBits >>> bitIdx) & 1) as 0 | 1;
					const c1 = firstCopyCoords[bitIdx];
					const c2 = secondCopyCoords[bitIdx];
					if (!c1 || !c2) throw new Error("Missing format coordinates");
					expect(matrix.get(c1[0], c1[1])).toBe(expectedBit);
					expect(matrix.get(c2[0], c2[1])).toBe(expectedBit);
				}

				// Dark module must stay dark
				expect(matrix.get(8, size - 8)).toBe(1);
			}
		}
	});
});
