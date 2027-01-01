// Allow wrapped tags, one missing bracket and inline commentary.
export const MARKER_LINE = /^[ \t]*[`*]{0,2}\[\[(OVERVIEW|SYNTHESIS|P\d+(?:,P\d+){0,7})\]{1,2}[`*]{0,2}[ \t]*(.*)$/gm;
